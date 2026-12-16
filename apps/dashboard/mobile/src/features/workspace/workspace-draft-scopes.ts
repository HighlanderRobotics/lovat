import type { Template } from '../forms/form-model';

type AccountScope = { origin: string; account: string; team: number };
export type TemplateScope = AccountScope & { form: string };
export type NoteScope = AccountScope & { match: string };
export type NoteEdit = { team: number; body: string };
export type NoteSnapshot = { revision: string; teams: number[]; notes: Record<string, string> };

export function templateDraftKey(scope: TemplateScope) {
  return 'lovat.dashboard.template-save.v1:' + JSON.stringify([scope.origin, scope.account, scope.team, scope.form]);
}

export function isTemplateDraft(_scope: TemplateScope, revision: string, value: Template) {
  return revision === 'new' && !!value && typeof value.id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value.id)
    && typeof value.name === 'string' && !!value.name.trim() && Array.isArray(value.questions) && value.questions.length > 0;
}

export function noteDraftKey(scope: NoteScope) {
  return 'lovat.dashboard.note-save.v1:' + JSON.stringify([scope.origin, scope.account, scope.team, scope.match]);
}
export function isNoteDraft(_scope: NoteScope, revision: string, edit: NoteEdit) {
  return revision !== 'new' && !!revision && !!edit && Number.isSafeInteger(edit.team) && edit.team > 0
    && typeof edit.body === 'string' && edit.body.length <= 10000;
}
