import type { Form } from './form-model';

export type FormScope = { origin: string; account: string; team: number; form: string | null };
export type FormCommand = {
  key: string; revision: string; value: Form;
  status: 'pending' | 'conflict' | 'blocked'; reason?: string;
};
type FormStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

export function formSaveKey(scope: FormScope) {
  return 'lovat.dashboard.form-save.v1:' + JSON.stringify([scope.origin, scope.account, scope.team, scope.form]);
}

function matchesScope(scope: FormScope, revision: string, id: string) {
  if (scope.form === null) return revision === 'new' && /^local:[0-9a-f-]{36}$/i.test(id);
  return revision !== 'new' && id === scope.form;
}

function decode(raw: string | null, scope: FormScope): FormCommand | undefined {
  if (!raw) return;
  const command = JSON.parse(raw) as Partial<FormCommand> | null;
  if (!command || typeof command.key !== 'string' || typeof command.revision !== 'string' || !command.value
    || !matchesScope(scope, command.revision, command.value.id) || !Array.isArray(command.value.questions) || !Array.isArray(command.value.responses)
    || !command.value.assignments || typeof command.value.assignments !== 'object' || !Array.isArray(command.value.shifts)
    || (command.status !== 'pending' && command.status !== 'conflict' && command.status !== 'blocked')) {
    throw new Error('This saved draft could not be read. No change was sent.');
  }
  return command as FormCommand;
}

function terminalStatus(error: unknown): 'conflict' | 'blocked' | undefined {
  const status = typeof error === 'object' && error && 'status' in error ? error.status : undefined;
  if (status === 412) return 'conflict';
  if (typeof status === 'number' && status >= 400 && status < 500 && ![401, 408, 429].includes(status)) return 'blocked';
}

export class FormSaveJournal<T> {
  private readonly running = new Set<string>();
  private readonly storage: FormStorage;
  private readonly newKey: () => string;
  constructor(storage: FormStorage, newKey: () => string) {
    this.storage = storage;
    this.newKey = newKey;
  }
  async read(scope: FormScope) {
    return decode(await this.storage.getItem(formSaveKey(scope)), scope);
  }
  private async exclusive<R>(scope: FormScope, run: (key: string) => Promise<R>) {
    const key = formSaveKey(scope);
    if (this.running.has(key)) throw new Error('This form is already saving.');
    this.running.add(key);
    try { return await run(key); }
    finally { this.running.delete(key); }
  }
  async discard(scope: FormScope) {
    return this.exclusive(scope, key => this.storage.removeItem(key));
  }
  async save(scope: FormScope, draft: { revision: string; value: Form } | undefined,
    canWrite: () => boolean, send: (command: FormCommand) => Promise<T>) {
    return this.exclusive(scope, async storageKey => {
      if (!canWrite()) throw new Error('Admin access is required to save this form.');
      let command = await this.read(scope);
      if (draft) {
        if (command) throw new Error('Review the existing saved draft before editing this form again.');
        if (!draft.revision || !matchesScope(scope, draft.revision, draft.value.id)) throw new Error('Reload this form before saving.');
        command = { ...draft, value: JSON.parse(JSON.stringify(draft.value)) as Form, key: this.newKey(), status: 'pending' };
        // The original body, revision and key must survive a lost reply or app restart.
        await this.storage.setItem(storageKey, JSON.stringify(command));
      }
      if (!command || command.status !== 'pending') throw new Error('This draft cannot be retried. Review the latest form first.');
      if (!canWrite()) throw new Error('Admin access is required to retry this form.');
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
