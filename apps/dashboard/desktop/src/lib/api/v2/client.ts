/**
 * `/v2/app` HTTP client.
 *
 * Spec: docs/rewrite/api/conventions.md. Implements the client side of the
 * shared conventions: bearer + `X-Lovat-Session` credentials, success envelopes
 * and problem documents, strong-ETag conditional reads, `If-Match`,
 * `Idempotency-Key`, `X-Lovat-Min-Revision`, at most six concurrent reads,
 * identical-read deduplication, bounded jittered GET retries, and one serialized
 * credential refresh after a 401 (`session_revoked` signs out instead).
 *
 * Framework-neutral: no Svelte, Tauri or storage imports. Inject `fetch`,
 * credentials and the snapshot store at startup.
 */

import {
	isRetriableStatus,
	parseEnvelope,
	parseProblem,
	ProblemError,
	TransportError,
	type Envelope,
	type ResponseMeta,
} from '#lib/contracts/http.ts';
import {
	OPERATIONS,
	operationPath,
	type OperationId,
	type OperationParams,
} from '#lib/contracts/operations.ts';

export const V2_BASE_URL = 'https://api.lovat.app/v2/app';
export const MAX_CONCURRENT_READS = 6;

export interface V2Credentials {
	/** Current Auth0 access JWT, or null when signed out. */
	accessToken(): Promise<string | null>;
	/** Opaque Lovat session binding from secure storage. */
	sessionBinding(): Promise<string | null>;
	/** Refresh the access token once; resolve false when refresh is impossible. */
	refresh(): Promise<boolean>;
	/** Observed `session_revoked`: lock the partition and go to signed-out state. */
	onSessionRevoked(): void;
}

/** Last validated representation of a GET, keyed per user/workspace partition. */
export interface SnapshotEntry {
	etag: string;
	envelope: Envelope<unknown>;
	validatedAt: string;
}

export interface SnapshotStore {
	get(
		key: string,
	): SnapshotEntry | undefined | Promise<SnapshotEntry | undefined>;
	set(key: string, entry: SnapshotEntry): void | Promise<void>;
}

export class MemorySnapshotStore implements SnapshotStore {
	private entries = new Map<string, SnapshotEntry>();
	get(key: string) {
		return this.entries.get(key);
	}
	set(key: string, entry: SnapshotEntry) {
		this.entries.set(key, entry);
	}
	clear() {
		this.entries.clear();
	}
}

export type QueryValue =
	string | number | boolean | readonly (string | number)[] | null | undefined;
export type Query = Record<string, QueryValue>;

export interface ReadOptions {
	query?: Query;
	/** Scoped revision from a preceding mutation (`X-Lovat-Min-Revision`). */
	minRevision?: string;
	signal?: AbortSignal;
}

export interface ReadResult<T> {
	data: T;
	meta: ResponseMeta;
	etag: string | null;
	/** True when the server answered 304 and the stored snapshot was reused. */
	notModified: boolean;
	requestId: string | null;
}

export interface MutateOptions {
	body?: unknown;
	ifMatch?: string;
	/** Generated once per logical action and reused across retries. */
	idempotencyKey?: string;
	signal?: AbortSignal;
}

export interface MutateResult<T> {
	status: number;
	data: T | null;
	meta: ResponseMeta | null;
	etag: string | null;
	location: string | null;
	replayed: boolean;
	requestId: string | null;
	idempotencyKey: string | null;
}

/** Side-effect-free previews need neither an idempotency key nor `If-Match`. */
const NO_IDEMPOTENCY: ReadonlySet<OperationId> = new Set<OperationId>([
	'forms.assignments.preview',
	'picklists.preview',
]);

export interface V2ClientOptions {
	baseUrl?: string;
	fetch: typeof globalThis.fetch;
	credentials: V2Credentials;
	snapshots?: SnapshotStore;
	/** Isolates snapshot keys per user/workspace partition. */
	partition?: () => string;
	maxConcurrentReads?: number;
	maxReadRetries?: number;
	random?: () => number;
	sleep?: (ms: number) => Promise<void>;
	now?: () => Date;
	newKey?: () => string;
}

/** Encode query arrays as repeated keys; reject empty explicit arrays. */
export function encodeQuery(query: Query | undefined): string {
	if (!query) return '';
	const params = new URLSearchParams();
	for (const key of Object.keys(query).sort()) {
		const value = query[key];
		if (value == null) continue;
		if (Array.isArray(value)) {
			if (value.length === 0)
				throw new RangeError(`Explicit empty array for ${key} is invalid`);
			for (const item of [...new Set(value.map(String))].sort())
				params.append(key, item);
		} else params.append(key, String(value));
	}
	const text = params.toString();
	return text ? `?${text}` : '';
}

class Semaphore {
	private active = 0;
	private waiting: (() => void)[] = [];
	constructor(private readonly limit: number) {}
	async run<T>(task: () => Promise<T>): Promise<T> {
		if (this.active >= this.limit)
			await new Promise<void>((resolve) => this.waiting.push(resolve));
		this.active++;
		try {
			return await task();
		} finally {
			this.active--;
			this.waiting.shift()?.();
		}
	}
}

function retryAfterMs(headers: Headers): number | null {
	const value = headers.get('Retry-After');
	if (!value) return null;
	const seconds = Number(value);
	if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
	const date = Date.parse(value);
	return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}

export class V2Client {
	readonly baseUrl: string;
	private readonly reads: Semaphore;
	private readonly inflight = new Map<string, Promise<ReadResult<unknown>>>();
	private refreshing: Promise<boolean> | null = null;
	private readonly snapshots: SnapshotStore;

	constructor(private readonly options: V2ClientOptions) {
		this.baseUrl = (options.baseUrl ?? V2_BASE_URL).replace(/\/+$/, '');
		this.reads = new Semaphore(
			options.maxConcurrentReads ?? MAX_CONCURRENT_READS,
		);
		this.snapshots = options.snapshots ?? new MemorySnapshotStore();
	}

	/** Scoped key for snapshot/query caches: partition + operation path + query. */
	snapshotKey(path: string, query?: Query): string {
		return `${this.options.partition?.() ?? 'anonymous'}|${path}${encodeQuery(query)}`;
	}

	read<T, Op extends OperationId = OperationId>(
		op: Op,
		params: OperationParams<Op>,
		options: ReadOptions = {},
	): Promise<ReadResult<T>> {
		if (OPERATIONS[op].method !== 'GET')
			throw new TypeError(`${op} is not a read operation`);
		const path = operationPath(op, params) + encodeQuery(options.query);
		const key = this.snapshotKey(operationPath(op, params), options.query);
		const dedupeKey = `${key}|${options.minRevision ?? ''}`;
		const existing = this.inflight.get(dedupeKey);
		if (existing) return existing as Promise<ReadResult<T>>;
		const promise = this.reads
			.run(() => this.readWithRetry<T>(path, key, options))
			.finally(() => this.inflight.delete(dedupeKey));
		this.inflight.set(dedupeKey, promise);
		return promise;
	}

	async mutate<T, Op extends OperationId = OperationId>(
		op: Op,
		params: OperationParams<Op>,
		options: MutateOptions = {},
	): Promise<MutateResult<T>> {
		const { method } = OPERATIONS[op];
		if (method === 'GET') throw new TypeError(`${op} is a read operation`);
		const idempotencyKey = NO_IDEMPOTENCY.has(op)
			? null
			: (options.idempotencyKey ?? this.newKey());
		const headers: Record<string, string> = {};
		if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
		if (options.ifMatch) headers['If-Match'] = options.ifMatch;
		const response = await this.send(
			method,
			operationPath(op, params),
			headers,
			options,
		);
		const requestId = response.headers.get('X-Request-Id');
		if (!response.ok)
			throw new ProblemError(
				parseProblem(response.status, response.body, requestId),
			);
		const envelope = response.body
			? parseEnvelope<T>(JSON.parse(response.body))
			: null;
		return {
			status: response.status,
			data: envelope?.data ?? null,
			meta: envelope?.meta ?? null,
			etag: response.headers.get('ETag'),
			location: response.headers.get('Location'),
			replayed: response.headers.get('Idempotency-Replayed') === 'true',
			requestId,
			idempotencyKey,
		};
	}

	private newKey(): string {
		return this.options.newKey?.() ?? globalThis.crypto.randomUUID();
	}

	private async readWithRetry<T>(
		path: string,
		key: string,
		options: ReadOptions,
	): Promise<ReadResult<T>> {
		const attempts = (this.options.maxReadRetries ?? 2) + 1;
		for (let attempt = 1; ; attempt++) {
			try {
				return await this.readOnce<T>(path, key, options);
			} catch (error) {
				const status = error instanceof ProblemError ? error.status : null;
				const retriable =
					error instanceof TransportError ||
					(status != null && isRetriableStatus(status));
				if (!retriable || attempt >= attempts || options.signal?.aborted)
					throw error;
				const hinted = error instanceof RetryHint ? error.afterMs : null;
				const base = 250 * 2 ** (attempt - 1);
				const jitter = (this.options.random ?? Math.random)() * base;
				await (this.options.sleep ?? defaultSleep)(hinted ?? base + jitter);
			}
		}
	}

	private async readOnce<T>(
		path: string,
		key: string,
		options: ReadOptions,
	): Promise<ReadResult<T>> {
		const stored = await this.snapshots.get(key);
		const headers: Record<string, string> = {};
		if (stored) headers['If-None-Match'] = stored.etag;
		if (options.minRevision)
			headers['X-Lovat-Min-Revision'] = options.minRevision;
		const response = await this.send('GET', path, headers, options);
		const requestId = response.headers.get('X-Request-Id');
		const validatedAt = (this.options.now?.() ?? new Date()).toISOString();
		if (response.status === 304) {
			if (!stored) throw new ProblemError(parseProblem(502, null, requestId));
			const etag = response.headers.get('ETag') ?? stored.etag;
			await this.snapshots.set(key, { ...stored, etag, validatedAt });
			return {
				data: stored.envelope.data as T,
				meta: stored.envelope.meta,
				etag,
				notModified: true,
				requestId,
			};
		}
		if (!response.ok) {
			const problem = parseProblem(response.status, response.body, requestId);
			const after = retryAfterMs(response.headers);
			throw after != null
				? new RetryHint(problem, after)
				: new ProblemError(problem);
		}
		const envelope = parseEnvelope<T>(JSON.parse(response.body));
		const etag = response.headers.get('ETag');
		if (etag) await this.snapshots.set(key, { etag, envelope, validatedAt });
		return {
			data: envelope.data,
			meta: envelope.meta,
			etag,
			notModified: false,
			requestId,
		};
	}

	/** One request with credentials; one serialized refresh and retry after a 401. */
	private async send(
		method: string,
		path: string,
		extra: Record<string, string>,
		options: { body?: unknown; signal?: AbortSignal },
	): Promise<RawResponse> {
		let response = await this.sendOnce(method, path, extra, options);
		if (response.status !== 401) return response;
		const problem = parseProblem(
			401,
			response.body,
			response.headers.get('X-Request-Id'),
		);
		if (problem.code === 'session_revoked') {
			this.options.credentials.onSessionRevoked();
			throw new ProblemError(problem);
		}
		if (!(await this.refreshOnce())) throw new ProblemError(problem);
		response = await this.sendOnce(method, path, extra, options);
		if (response.status === 401) {
			const retried = parseProblem(
				401,
				response.body,
				response.headers.get('X-Request-Id'),
			);
			if (retried.code === 'session_revoked')
				this.options.credentials.onSessionRevoked();
			throw new ProblemError(retried);
		}
		return response;
	}

	private refreshOnce(): Promise<boolean> {
		this.refreshing ??= this.options.credentials
			.refresh()
			.catch(() => false)
			.finally(() => {
				this.refreshing = null;
			});
		return this.refreshing;
	}

	private async sendOnce(
		method: string,
		path: string,
		extra: Record<string, string>,
		options: { body?: unknown; signal?: AbortSignal },
	): Promise<RawResponse> {
		const [token, binding] = await Promise.all([
			this.options.credentials.accessToken(),
			this.options.credentials.sessionBinding(),
		]);
		const headers: Record<string, string> = {
			Accept: 'application/json',
			...extra,
		};
		if (token) headers.Authorization = `Bearer ${token}`;
		if (binding) headers['X-Lovat-Session'] = binding;
		let body: string | undefined;
		if (options.body !== undefined) {
			headers['Content-Type'] = 'application/json';
			body = JSON.stringify(options.body);
		}
		let response: Response;
		try {
			response = await this.options.fetch(this.baseUrl + path, {
				method,
				headers,
				body,
				signal: options.signal,
			});
		} catch (error) {
			if (options.signal?.aborted) throw error;
			throw new TransportError(error);
		}
		const text =
			response.status === 204 || response.status === 304
				? ''
				: await response.text();
		return {
			status: response.status,
			ok: response.ok,
			headers: response.headers,
			body: text,
		};
	}
}

interface RawResponse {
	status: number;
	ok: boolean;
	headers: Headers;
	body: string;
}

/** A retriable problem carrying the server's `Retry-After` hint. */
class RetryHint extends ProblemError {
	constructor(
		problem: ConstructorParameters<typeof ProblemError>[0],
		readonly afterMs: number,
	) {
		super(problem);
	}
}

const defaultSleep = (ms: number) =>
	new Promise<void>((resolve) => setTimeout(resolve, ms));
