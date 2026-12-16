import type { Form } from './form-model';
import { WorkspaceJournal, type WorkspaceStorage } from '../workspace/workspace-journal.ts';

export type FormScope = { origin: string; account: string; team: number; form: string | null };

export function formSaveKey(scope: FormScope) {
  return 'lovat.dashboard.form-save.v1:' + JSON.stringify([scope.origin, scope.account, scope.team, scope.form]);
}

function matchesScope(scope: FormScope, revision: string, id: string) {
  if (scope.form === null) return revision === 'new' && /^local:[0-9a-f-]{36}$/i.test(id);
  return revision !== 'new' && id === scope.form;
}

function valid(scope: FormScope, revision: string, value: Form) {
  return !!value && matchesScope(scope, revision, value.id)
    && Array.isArray(value.questions) && Array.isArray(value.responses)
    && !!value.assignments && typeof value.assignments === 'object' && Array.isArray(value.shifts);
}

export class FormSaveJournal<T> extends WorkspaceJournal<FormScope, Form, T> {
  constructor(storage: WorkspaceStorage, newKey: () => string) {
    super(storage, newKey, formSaveKey, valid);
  }
}
