export type WorkspaceCommand<V> = {
  key: string; revision: string; value: V;
  status: 'pending' | 'conflict' | 'blocked'; reason?: string;
};
export type WorkspaceStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

function terminalStatus(error: unknown): 'conflict' | 'blocked' | undefined {
  const status = typeof error === 'object' && error && 'status' in error ? error.status : undefined;
  if (status === 412) return 'conflict';
  if (typeof status === 'number' && status >= 400 && status < 500 && ![401, 408, 429].includes(status)) return 'blocked';
}

export class WorkspaceJournal<S, V, T> {
  private readonly running = new Set<string>();
  private readonly storage: WorkspaceStorage;
  private readonly newKey: () => string;
  private readonly keyFor: (scope: S) => string;
  private readonly valid: (scope: S, revision: string, value: V) => boolean;
  constructor(storage: WorkspaceStorage, newKey: () => string, keyFor: (scope: S) => string,
    valid: (scope: S, revision: string, value: V) => boolean) {
    this.storage = storage;
    this.newKey = newKey;
    this.keyFor = keyFor;
    this.valid = valid;
  }
  async read(scope: S) {
    const raw = await this.storage.getItem(this.keyFor(scope));
    if (raw == null) return;
    try {
      const command = JSON.parse(raw) as Partial<WorkspaceCommand<V>> | null;
      if (command && typeof command.key === 'string' && !!command.key && typeof command.revision === 'string'
        && !!command.revision && command.value != null && this.valid(scope, command.revision, command.value)
        && (command.status === 'pending' || command.status === 'conflict' || command.status === 'blocked')) {
        return command as WorkspaceCommand<V>;
      }
    } catch { /* Per-resource journals never send an unreadable stored command. */ }
    throw new Error('This saved draft could not be read. No change was sent.');
  }
  private async exclusive<R>(scope: S, run: (key: string) => Promise<R>) {
    const key = this.keyFor(scope);
    if (this.running.has(key)) throw new Error('This item is already saving.');
    this.running.add(key);
    try { return await run(key); }
    finally { this.running.delete(key); }
  }
  async discard(scope: S) {
    return this.exclusive(scope, key => this.storage.removeItem(key));
  }
  async save(scope: S, draft: { revision: string; value: V } | undefined,
    canWrite: () => boolean, send: (command: WorkspaceCommand<V>) => Promise<T>) {
    return this.exclusive(scope, async storageKey => {
      if (!canWrite()) throw new Error('Admin access is required to save this item.');
      let command = await this.read(scope);
      if (draft) {
        if (command) throw new Error('Review the existing saved draft before editing this item again.');
        if (!draft.revision || !this.valid(scope, draft.revision, draft.value)) throw new Error('Reload this item before saving.');
        command = { ...draft, value: JSON.parse(JSON.stringify(draft.value)) as V, key: this.newKey(), status: 'pending' };
        // The original body, revision and key must survive a lost reply or app restart.
        await this.storage.setItem(storageKey, JSON.stringify(command));
      }
      if (!command || command.status !== 'pending') throw new Error('This draft cannot be retried. Review the latest item first.');
      if (!canWrite()) throw new Error('Admin access is required to retry this item.');
      let result: T;
      try { result = await send(command); }
      catch (error) {
        const status = terminalStatus(error);
        if (status) {
          const reason = error instanceof Error ? error.message : 'Save rejected.';
          await this.storage.setItem(storageKey, JSON.stringify({ ...command, status, reason }));
        }
        throw error;
      }
      // A failed cleanup leaves the same acknowledged command available for a safe replay.
      const cleaned = await this.storage.removeItem(storageKey).then(() => true, () => false);
      return { result, cleaned };
    });
  }
}
