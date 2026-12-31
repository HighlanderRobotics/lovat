import { request } from './client';
import { ApiError } from '../request-error';
import type { Resource } from './types';
import type { Form } from '../../features/forms/form-model';

export const readForm = (id: string, signal: AbortSignal) =>
  request<Resource<Form>>(resourcePath('forms', id), { signal });
export async function readFormPhoto(ref: string, signal?: AbortSignal) {
  const result = await request<{ data: string }>('/v1/manager/form-photos?ref=' + encodeURIComponent(ref), { signal });
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(result.data)) throw new Error('Invalid photo');
  return result.data;
}
export const deleteForm = (id: string, revision: string, commandId: string) =>
  request(resourcePath('forms', id), { method: 'DELETE', headers: {
    'If-Match': JSON.stringify(revision), 'Idempotency-Key': commandId,
  } });

type WorkspaceKind = 'forms' | 'templates' | 'strategies' | 'post-match';

export async function workspacePage<T>(kind: WorkspaceKind, skip: number, signal?: AbortSignal) {
  const page = await request<{ items: Resource<T>[]; nextSkip: number | null }>(
    `/v1/manager/workspace/${kind}?skip=${skip}`, { signal });
  if (!Array.isArray(page?.items) || (page.nextSkip !== null &&
      (!Number.isSafeInteger(page.nextSkip) || page.nextSkip <= skip))) {
    throw new Error('Could not read this list page.');
  }
  return { items: page.items.filter(row => !row.deleted), nextSkip: page.nextSkip };
}

export async function workspace<T>(kind: WorkspaceKind, signal?: AbortSignal) {
  const rows: Resource<T>[] = [];
  let skip: number | null = 0;
  while (skip !== null) {
    const page: { items: Resource<T>[]; nextSkip: number | null } = await workspacePage<T>(kind, skip, signal);
    rows.push(...page.items);
    skip = page.nextSkip;
  }
  return rows;
}

function resourcePath(kind: WorkspaceKind, id: string) {
  return '/v1/manager/workspace/' + kind + '/' + encodeURIComponent(id);
}


export async function saveWorkspaceResource<T extends { id: string }>(
  kind: WorkspaceKind, value: T, revision: string, commandId: string,
) {
  const path = resourcePath(kind, value.id);
  const headers = { 'If-Match': JSON.stringify(revision), 'Idempotency-Key': commandId };
  try {
    return await request<Resource<T>>(path, {
      method: 'PUT', body: kind === 'forms' ? { ...value, responses: [] } : value, headers,
    });
  } catch (error) {
    // A queued save from an older app may have succeeded with the full body.
    // Retry that exact historical payload only when the receipt hash differs.
    if (kind !== 'forms' || !(error instanceof ApiError) || error.status !== 409 ||
        error.message !== 'This save key was already used for another change') throw error;
    return request<Resource<T>>(path, { method: 'PUT', body: value, headers });
  }
}

export const postMatchResponses = <T>(skip: number, signal?: AbortSignal) =>
  request<{ items: T[]; nextSkip: number | null }>('/v1/manager/post-match-responses?take=25&skip=' + skip, { signal });
