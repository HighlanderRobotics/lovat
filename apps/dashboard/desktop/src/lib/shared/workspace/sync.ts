import { apiErrorFromBody, lovatAPI, raise } from '#lib/api/client.ts';
import { loadDraft, saveDraft } from './storage.ts';

type Resource<T> = { id: string; revision: string; value: T; deleted: boolean };
type Command<T> = {
	id: string;
	key: string;
	expected: string;
	value: T | null;
};
type State<T> = {
	revisions: Record<string, string>;
	values: Record<string, string>;
	pending: Command<T>[];
};
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** Individual conditional writes; failed commands retain their original retry key and base revision. */
export class WorkspaceSync<T extends { id: string }> {
	private state: State<T>;
	private requested: T[] = [];
	private draining?: Promise<void>;
	private blocked = false;
	private failure = '';
	private ready = false;
	constructor(
		private partition: string,
		private kind: 'forms' | 'templates' | 'strategies',
		private notice: (message: string) => void,
		private canWrite: () => boolean,
		private isLocalOnly?: (item: T) => boolean,
		private resumePending = false,
	) {
		this.state = loadDraft<State<T>>(partition, `sync:${kind}`, {
			revisions: {},
			values: {},
			pending: [],
		});
		if (
			!this.state ||
			!Array.isArray(this.state.pending) ||
			!this.state.revisions ||
			!this.state.values
		)
			this.state = { revisions: {}, values: {}, pending: [] };
	}
	private path(id?: string) {
		return `/v1/manager/workspace/${this.kind}${id ? '/' + encodeURIComponent(id) : ''}`;
	}
	private persist() {
		const warning = saveDraft(this.partition, `sync:${this.kind}`, this.state);
		if (warning) throw new Error(warning);
	}
	async load(local: T[]): Promise<T[]> {
		const rows: Resource<T>[] = [];
		let skip: number | null = 0;
		do {
			const response = await lovatAPI.resource(
				'GET',
				`${this.path()}?skip=${skip}`,
			);
			if (!response.ok) raise(response, `Could not load shared ${this.kind}.`);
			const page = response.json<{
				items: Resource<T>[];
				nextSkip: number | null;
			}>();
			rows.push(...page.items);
			skip = page.nextSkip;
		} while (skip !== null);
		if (this.isLocalOnly) {
			const ignore = this.isLocalOnly;
			const ignoredIds = new Set(
				rows.filter((row) => ignore(row.value)).map((row) => row.id),
			);
			for (const [id, value] of Object.entries(this.state.values)) {
				if (ignore(JSON.parse(value))) ignoredIds.add(id);
			}
			for (const { id, value } of this.state.pending) {
				if (value && ignore(value)) ignoredIds.add(id);
			}
			this.state.pending = this.state.pending.filter(
				(command) => !ignoredIds.has(command.id),
			);
			for (const id of ignoredIds) {
				delete this.state.revisions[id];
				delete this.state.values[id];
			}
			rows.splice(
				0,
				rows.length,
				...rows.filter((row) => !ignoredIds.has(row.id)),
			);
			local = local.filter((item) => !ignore(item));
		}
		const known = new Set(Object.keys(this.state.values));
		const values = new Map(rows.map((row) => [row.id, row.value]));
		if (!this.state.pending.length) {
			this.state.revisions = Object.fromEntries(
				rows.map((r) => [r.id, r.revision]),
			);
			this.state.values = Object.fromEntries(
				rows.map((r) => [r.id, JSON.stringify(r.value)]),
			);
		} else {
			// Preserve unsent commands over fresh reads; never replace their original If-Match.
			for (const command of this.state.pending) {
				if (command.value) values.set(command.id, command.value);
				else values.delete(command.id);
			}
			for (const row of rows)
				if (!this.state.pending.some((c) => c.id === row.id)) {
					this.state.revisions[row.id] = row.revision;
					this.state.values[row.id] = JSON.stringify(row.value);
				}
		}
		// Preserve later local edits made after the command that first failed.
		for (const command of this.state.pending) {
			const latest = local.find((item) => item.id === command.id);
			if (latest && command.value !== null) values.set(command.id, latest);
			else values.delete(command.id);
		}
		// Device-only drafts from the previous release are retained until explicitly edited.
		for (const item of local)
			if (
				!values.has(item.id) &&
				!known.has(item.id) &&
				!this.state.pending.some((c) => c.id === item.id && c.value === null)
			)
				values.set(item.id, item);
		this.ready = true;
		this.persist();
		this.requested = clone([...values.values()]);
		if (this.state.pending.length) {
			if (this.resumePending && this.canWrite()) void this.flush();
			else if (!this.resumePending)
				this.notice(
					this.canWrite()
						? 'You have unsynced changes. Review them and save to retry.'
						: 'Pending changes require Admin review.',
				);
		}
		return [...values.values()];
	}
	save(items: T[]) {
		if (!this.ready) {
			this.notice(
				'Changes are saved on this device. Shared data has not loaded; reload before syncing.',
			);
			return;
		}
		this.requested = clone(items);
		if (!this.canWrite()) {
			this.notice('Read-only access. Pending changes require Admin review.');
			return;
		}
		if (this.blocked) {
			this.notice(this.failure);
			return;
		}
		void this.flush();
	}
	retry(items: T[]) {
		if (!this.ready) {
			this.notice('Reload shared data before retrying. Your draft is kept.');
			return;
		}
		if (!this.canWrite()) {
			this.notice('Pending changes require Admin review.');
			return;
		}
		this.blocked = false;
		this.failure = '';
		this.requested = clone(items);
		void this.flush();
	}
	private flush(): Promise<void> {
		if (this.draining) return this.draining;
		this.draining = this.drain()
			.catch((error) => {
				this.blocked = true;
				this.failure = `${error instanceof Error ? error.message : 'Save failed.'} Your draft is kept on this device. Reload to review and retry.`;
				this.notice(this.failure);
			})
			.finally(() => {
				this.draining = undefined;
			});
		return this.draining;
	}
	private async drain() {
		this.notice('Saving…');
		for (;;) {
			if (!this.canWrite())
				throw new Error('Admin access is required to sync changes.');
			if (!this.state.pending.length) {
				const current = new Map(this.requested.map((item) => [item.id, item]));
				for (const item of this.requested) {
					if (this.state.values[item.id] !== JSON.stringify(item))
						this.state.pending.push({
							id: item.id,
							key: crypto.randomUUID(),
							expected: this.state.revisions[item.id] ?? 'new',
							value: clone(item),
						});
				}
				for (const id of Object.keys(this.state.values))
					if (!current.has(id))
						this.state.pending.push({
							id,
							key: crypto.randomUUID(),
							expected: this.state.revisions[id],
							value: null,
						});
				if (!this.state.pending.length) {
					this.notice('');
					return;
				}
				this.persist();
			}
			const command = this.state.pending[0];
			let response = await lovatAPI.resource(
				command.value ? 'PUT' : 'DELETE',
				this.path(command.id),
				command.value && this.kind === 'forms'
					? {
							...command.value,
							responses: [],
							voidedResponseIds: (
								(
									command.value as T & {
										responses?: { id: string; voided?: boolean }[];
									}
								).responses ?? []
							)
								.filter((r) => r.voided)
								.map((r) => r.id),
						}
					: (command.value ?? undefined),
				{ 'If-Match': `"${command.expected}"`, 'Idempotency-Key': command.key },
			);
			// Replay a pre-upgrade command with its original payload if it already committed.
			if (
				this.kind === 'forms' &&
				command.value &&
				response.status === 409 &&
				apiErrorFromBody(response.body).message ===
					'This save key was already used for another change'
			) {
				response = await lovatAPI.resource(
					'PUT',
					this.path(command.id),
					command.value,
					{
						'If-Match': `"${command.expected}"`,
						'Idempotency-Key': command.key,
					},
				);
			}
			if (!response.ok) raise(response, 'Could not save this shared item.');
			const saved = response.json<Resource<T>>();
			if (saved.deleted) {
				delete this.state.revisions[saved.id];
				delete this.state.values[saved.id];
			} else {
				this.state.revisions[saved.id] = saved.revision;
				this.state.values[saved.id] = JSON.stringify(command.value);
			}
			this.state.pending.shift();
			this.persist();
		}
	}
}
