/**
 * Durable outbox for queueable `/v2/app` writes.
 *
 * Spec: docs/rewrite/architecture/offline-and-sync.md (operation matrix, replay
 * algorithm, conflict handling) and auth-and-permissions.md (downgrade
 * behavior). Pure replay logic over an injected store and executor, so the
 * same rules run against SQLite, IndexedDB or memory.
 *
 * - Only operations in `QUEUEABLE_OPERATIONS` are accepted.
 * - Shared (admin) writes require the current role at enqueue *and* at send.
 *   An observed downgrade blocks them; a later promotion does not resume them.
 * - Retries reuse the original idempotency key and body. A transport failure is
 *   an unknown outcome and is retried, never reported as failed or synced.
 * - 401 pauses, 403 blocks, 412 keeps the draft as a conflict, 400/422 keep the
 *   input as invalid; none retry indefinitely.
 * - One operation per resource is in flight, in enqueue order.
 */

import {
	ProblemError,
	TransportError,
	isRetriableStatus,
} from '#lib/contracts/http.ts';
import {
	MUTATION_ACCESS,
	QUEUEABLE_OPERATIONS,
	type OperationId,
} from '#lib/contracts/operations.ts';
import { can, type Role } from '#lib/contracts/roles.ts';

export type OutboxState =
	| 'queued'
	| 'paused'
	| 'conflict'
	| 'blocked'
	| 'invalid'
	| 'review'
	| 'acknowledged';

export interface OutboxOperation {
	/** Doubles as the Idempotency-Key; never regenerated for a retry. */
	operationId: string;
	op: OperationId;
	params: Record<string, string>;
	body?: unknown;
	ifMatch?: string;
	/** Resource identity used for per-resource ordering and draft matching. */
	resourceKey: string;
	/** Local draft revision this operation carries. */
	localRevision: number;
	/** Replaceable desired-state/snapshot writes may coalesce before first send. */
	replaceable: boolean;
	state: OutboxState;
	attempts: number;
	nextAttemptAt: number;
	createdAt: number;
	lastErrorCode: string | null;
}

export interface OutboxStore {
	load(): Promise<OutboxOperation[]>;
	put(operation: OutboxOperation): Promise<void>;
	remove(operationId: string): Promise<void>;
}

export class MemoryOutboxStore implements OutboxStore {
	readonly rows = new Map<string, OutboxOperation>();
	async load() {
		return [...this.rows.values()].map((row) => ({ ...row }));
	}
	async put(operation: OutboxOperation) {
		this.rows.set(operation.operationId, { ...operation });
	}
	async remove(operationId: string) {
		this.rows.delete(operationId);
	}
}

export type Executor = (operation: OutboxOperation) => Promise<unknown>;

export interface OutboxOptions {
	store: OutboxStore;
	execute: Executor;
	now?: () => number;
	random?: () => number;
	newId?: () => string;
	/** Bounded concurrency across unrelated resources. */
	concurrency?: number;
	/** Must not exceed the server's idempotency receipt retention. */
	retentionMs?: number;
	onAcknowledged?: (operation: OutboxOperation, result: unknown) => void;
	onSettled?: (operation: OutboxOperation) => void;
}

export interface EnqueueInput {
	op: OperationId;
	params?: Record<string, string>;
	body?: unknown;
	ifMatch?: string;
	resourceKey: string;
	localRevision?: number;
	replaceable?: boolean;
}

export class OutboxRejection extends Error {
	constructor(readonly reason: 'online_only' | 'permission') {
		super(
			reason === 'online_only'
				? 'This action needs a connection and cannot be queued.'
				: 'Your role does not allow this change.',
		);
		this.name = 'OutboxRejection';
	}
}

const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;
const MAX_BACKOFF = 5 * 60 * 1000;

/** Whether `role` may send this operation right now. */
export function roleMaySend(op: OperationId, role: Role | null): boolean {
	const access = MUTATION_ACCESS[op];
	if (!access || role == null) return false;
	if (access.kind === 'admin')
		return role === 'admin' && can(role, access.capability);
	return true;
}

export class Outbox {
	private operations: OutboxOperation[] = [];
	private loaded = false;
	private draining: Promise<void> | null = null;

	constructor(private readonly options: OutboxOptions) {}

	private now() {
		return this.options.now?.() ?? Date.now();
	}

	async load() {
		this.operations = (await this.options.store.load()).sort(
			(a, b) => a.createdAt - b.createdAt,
		);
		this.loaded = true;
	}

	list(): readonly OutboxOperation[] {
		return this.operations;
	}

	pendingFor(resourceKey: string): OutboxOperation[] {
		return this.operations.filter((o) => o.resourceKey === resourceKey);
	}

	async enqueue(
		input: EnqueueInput,
		role: Role | null,
	): Promise<OutboxOperation> {
		if (!this.loaded) await this.load();
		if (!QUEUEABLE_OPERATIONS.has(input.op))
			throw new OutboxRejection('online_only');
		if (!roleMaySend(input.op, role)) throw new OutboxRejection('permission');
		const now = this.now();
		const replaceable = input.replaceable ?? false;
		if (replaceable) {
			// Coalesce only with an operation that has never been sent.
			const prior = this.operations.find(
				(o) =>
					o.resourceKey === input.resourceKey &&
					o.op === input.op &&
					o.replaceable &&
					o.attempts === 0 &&
					o.state === 'queued',
			);
			if (prior) {
				const updated: OutboxOperation = {
					...prior,
					body: input.body,
					ifMatch: input.ifMatch ?? prior.ifMatch,
					localRevision: input.localRevision ?? prior.localRevision + 1,
				};
				await this.options.store.put(updated);
				this.replace(updated);
				return updated;
			}
		}
		const operation: OutboxOperation = {
			operationId: this.options.newId?.() ?? globalThis.crypto.randomUUID(),
			op: input.op,
			params: input.params ?? {},
			body: input.body,
			ifMatch: input.ifMatch,
			resourceKey: input.resourceKey,
			localRevision: input.localRevision ?? 1,
			replaceable,
			state: 'queued',
			attempts: 0,
			nextAttemptAt: now,
			createdAt: now,
			lastErrorCode: null,
		};
		await this.options.store.put(operation);
		this.operations.push(operation);
		return operation;
	}

	/**
	 * Apply an observed role. A downgrade blocks queued shared writes. A
	 * promotion never unblocks them: they need fresh review and explicit Save.
	 */
	async applyRole(role: Role | null) {
		for (const operation of this.operations) {
			if (operation.state === 'acknowledged' || operation.state === 'blocked')
				continue;
			if (!roleMaySend(operation.op, role))
				await this.settle(operation, 'blocked', 'permission_denied');
		}
	}

	/** Resume after successful reauthentication. */
	async resume() {
		for (const operation of this.operations) {
			if (operation.state === 'paused') {
				operation.state = 'queued';
				operation.nextAttemptAt = this.now();
				await this.options.store.put(operation);
			}
		}
	}

	/** Explicitly discard an operation (e.g. user chose Load latest). */
	async discard(operationId: string) {
		this.operations = this.operations.filter(
			(o) => o.operationId !== operationId,
		);
		await this.options.store.remove(operationId);
	}

	/** Send every ready operation once; concurrent callers share one drain. */
	drain(role: Role | null): Promise<void> {
		this.draining ??= this.drainOnce(role).finally(() => {
			this.draining = null;
		});
		return this.draining;
	}

	private async drainOnce(role: Role | null) {
		if (!this.loaded) await this.load();
		await this.applyRole(role);
		const concurrency = this.options.concurrency ?? 4;
		for (;;) {
			if (this.operations.some((o) => o.state === 'paused')) return;
			const ready = this.readyHeads();
			if (ready.length === 0) return;
			const batch = ready.slice(0, concurrency);
			await Promise.all(
				batch.map((operation) => this.sendOne(operation, role)),
			);
			// Stop after one pass when everything left is waiting for backoff.
			if (
				batch.every((o) => o.state === 'queued' && o.nextAttemptAt > this.now())
			)
				return;
		}
	}

	/** The oldest unsettled operation per resource, if it is due. */
	private readyHeads(): OutboxOperation[] {
		const seen = new Set<string>();
		const heads: OutboxOperation[] = [];
		const now = this.now();
		for (const operation of this.operations) {
			if (seen.has(operation.resourceKey)) continue;
			if (operation.state === 'acknowledged') continue;
			seen.add(operation.resourceKey);
			// A conflict/blocked/invalid head holds back later edits to the same resource.
			if (operation.state === 'queued' && operation.nextAttemptAt <= now)
				heads.push(operation);
		}
		return heads;
	}

	private async sendOne(operation: OutboxOperation, role: Role | null) {
		if (!roleMaySend(operation.op, role)) {
			await this.settle(operation, 'blocked', 'permission_denied');
			return;
		}
		const retention = this.options.retentionMs ?? SEVEN_DAYS;
		if (
			operation.attempts > 0 &&
			this.now() - operation.createdAt > retention
		) {
			await this.settle(operation, 'review', 'receipt_expired');
			return;
		}
		operation.attempts += 1;
		await this.options.store.put(operation);
		try {
			const result = await this.options.execute(operation);
			operation.state = 'acknowledged';
			this.operations = this.operations.filter((o) => o !== operation);
			await this.options.store.remove(operation.operationId);
			this.options.onAcknowledged?.(operation, result);
		} catch (error) {
			await this.handleFailure(operation, error);
		}
	}

	private async handleFailure(operation: OutboxOperation, error: unknown) {
		if (error instanceof TransportError)
			return this.backoff(operation, 'network_error');
		if (!(error instanceof ProblemError))
			return this.backoff(operation, 'unknown_error');
		const { status, code } = error;
		if (status === 401) return this.settle(operation, 'paused', code);
		if (status === 403 || status === 404)
			return this.settle(operation, 'blocked', code);
		if (status === 412 || status === 428)
			return this.settle(operation, 'conflict', code);
		if (status === 400 || status === 422)
			return this.settle(operation, 'invalid', code);
		if (status === 409 && code === 'operation_in_progress')
			return this.backoff(operation, code);
		if (status === 409) return this.settle(operation, 'review', code);
		if (isRetriableStatus(status) || status >= 500)
			return this.backoff(operation, code);
		return this.settle(operation, 'review', code);
	}

	private async backoff(operation: OutboxOperation, code: string) {
		const base = Math.min(MAX_BACKOFF, 1000 * 2 ** (operation.attempts - 1));
		const jitter = (this.options.random ?? Math.random)() * base * 0.5;
		operation.state = 'queued';
		operation.lastErrorCode = code;
		operation.nextAttemptAt = this.now() + base + jitter;
		await this.options.store.put(operation);
	}

	private async settle(
		operation: OutboxOperation,
		state: OutboxState,
		code: string,
	) {
		operation.state = state;
		operation.lastErrorCode = code;
		await this.options.store.put(operation);
		this.options.onSettled?.(operation);
	}

	private replace(operation: OutboxOperation) {
		this.operations = this.operations.map((o) =>
			o.operationId === operation.operationId ? operation : o,
		);
	}
}
