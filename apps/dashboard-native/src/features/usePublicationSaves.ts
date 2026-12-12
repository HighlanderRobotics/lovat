import { randomUUID } from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { request, saveWorkspaceResource, type Resource } from '../lib/api';
import { apiOrigin } from '../lib/api-origin';
import { useDashboard } from '../lib/navigation';
import type { Template } from './form-model';
import { useWorkspaceJournal } from './useWorkspaceJournal';
import { WorkspaceJournal } from './workspace-journal';
import { isNoteDraft, isTemplateDraft, noteDraftKey, templateDraftKey, type NoteEdit, type NoteScope,
  type NoteSnapshot, type TemplateScope } from './workspace-draft-scopes';

const templateJournal = new WorkspaceJournal<TemplateScope, Template, Resource<Template>>(AsyncStorage, randomUUID, templateDraftKey, isTemplateDraft);
const noteJournal = new WorkspaceJournal<NoteScope, NoteEdit, NoteSnapshot>(AsyncStorage, randomUUID, noteDraftKey, isNoteDraft);

function useDraftAccount() {
  const { profile } = useDashboard();
  const team = profile.team?.team.number;
  const account = team != null ? { account: profile.id, origin: apiOrigin, team } : undefined;
  return { account, admin: profile.role === 'SCOUTING_LEAD' && !!account };
}

export function useTemplateSave(form: string, current: boolean) {
  const { account, admin } = useDraftAccount();
  return useWorkspaceJournal(account && { ...account, form }, current, admin, templateDraftKey, templateJournal,
    command => saveWorkspaceResource('templates', command.value, command.revision, command.key));
}

export function useAllianceNoteSave(match: string, current: boolean) {
  const { account, admin } = useDraftAccount();
  return useWorkspaceJournal(account && { ...account, match }, current, admin, noteDraftKey, noteJournal,
    // This endpoint deduplicates an unchanged note and uses If-Match for other writes.
    // The local key does not imply a server receipt for alliance notes.
    command => request<NoteSnapshot>('/v1/manager/alliance-notes/' + encodeURIComponent(match), {
      method: 'PUT', body: command.value, headers: { 'If-Match': JSON.stringify(command.revision) },
    }));
}
