import { request } from './client';
import type { NoteEdit, NoteSnapshot } from '../../features/workspace/workspace-draft-scopes';

const picklists = (kind: 'manual' | 'weighted') => '/v1/manager/' + (kind === 'manual' ? 'mutablepicklists' : 'picklists');
const picklist = (kind: 'manual' | 'weighted', id: string) => picklists(kind) + '/' + encodeURIComponent(id);
const notes = (match: string) => '/v1/manager/alliance-notes/' + encodeURIComponent(match);
export const listPicklists = <T>(kind: 'manual' | 'weighted', signal: AbortSignal) =>
  request<T[]>(picklists(kind), { signal });
export const readPicklist = <T>(kind: 'manual' | 'weighted', id: string, signal: AbortSignal) =>
  request<T>(picklist(kind, id), { signal });
export const saveManualPicklist = (id: string, name: string, teams: number[]) =>
  request(picklist('manual', id), { method: 'PUT', body: { name, teams } });
export const publishPicklist = (body: unknown) => request(picklists('weighted'), { method: 'POST', body });
export const rankPicklist = <T>(query: string, signal?: AbortSignal) =>
  request<{ teams: T[] }>('/v1/analysis/picklist?' + query, { signal });
export const allianceNotes = (match: string, signal: AbortSignal) => request<NoteSnapshot>(notes(match), { signal });
export const saveAllianceNotes = (match: string, body: NoteEdit, revision: string) =>
  request<NoteSnapshot>(notes(match), { method: 'PUT', body, headers: { 'If-Match': JSON.stringify(revision) } });
