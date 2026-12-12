import { accessToken, expireRejectedToken } from './auth';
import { browserMode, browserRequest } from './browser-preview';

import { apiOrigin } from './api-origin';
import { ApiError, NetworkError } from './request-error';
export { ApiError } from './request-error';
export type Team = { number: number; name: string; avatar?: string | null };
export type Event = { key: string; name: string; location?: string; date?: string };
export type Person = { id: string; username: string | null; email: string; role: 'ANALYST' | 'SCOUTING_LEAD' | null };
export type Profile = Person & { team: { team: Team } | null };
export type Ranking = Team & { rank: number | null; rankingPoints: number | null; matchesPlayed: number | null };
export type Scout = { uuid: string; name: string };
export type Slot = { number: number; scouters: { name: string; scouted: boolean }[]; externalReports: number };
export type Match = {
  key: string; label: string; number: number; qualification: boolean;
  phase: 'Completed' | 'In progress' | 'Upcoming'; scouted: boolean;
  red: Slot[]; blue: Slot[];
  scores?: Record<'red' | 'blue', { score: number | null; rankingBonuses?: boolean[]; fouls?: number; autoClimb?: number; climb?: number }>;
};
export type Resource<T> = { id: string; revision: string; deleted: boolean; value: T };

export async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal; headers?: Record<string, string> } = {},
): Promise<T> {
  if (browserMode === 'preview' || browserMode === 'disabled') {
    if (options.signal?.aborted) throw new Error('Preview request cancelled.');
    const { status, value } = browserRequest(path, options.method ?? 'GET');
    if (status >= 400) throw new ApiError(status, (value as { message: string }).message);
    return value as T;
  }
  const token = await accessToken();
  if (!token) {
    await expireRejectedToken(null);
    throw new ApiError(401, 'Sign in to continue.');
  }
  const { method = 'GET', body, signal, headers } = options;
  if (browserMode === 'authenticated' && (!path.startsWith('/') || path.startsWith('//') || path.includes('\\'))) {
    throw new ApiError(400, 'Invalid Lovat API path.');
  }
  let response: Response;
  try {
    response = await fetch(apiOrigin + path, {
      method, signal,
      ...(browserMode === 'authenticated' ? { credentials: 'omit', redirect: 'error' } as const : {}),
      headers: { Authorization: 'Bearer ' + token, ...(browserMode === 'native' ? { 'X-Lovat-Error-Format': 'json-v1' } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted || !(error instanceof TypeError)) throw error;
    throw new NetworkError(error.message);
  }
  const raw = await response.text();
  let data: unknown = raw;
  if (raw) try { data = JSON.parse(raw); } catch { /* Legacy writes can return plain text. */ }
  if (!response.ok) {
    if (response.status === 401) await expireRejectedToken(token);
    const message = typeof data === 'object' && data && 'message' in data && typeof data.message === 'string'
      ? data.message : 'Could not complete this request.';
    throw new ApiError(response.status, message);
  }
  return data as T;
}

type WireMatch = {
  matchNumber: number; matchType: number; finished: boolean; scouted: boolean;
  team1: Slot; team2: Slot; team3: Slot; team4: Slot; team5: Slot; team6: Slot;
  scores?: Match['scores'];
};

export async function schedule(event: string, signal?: AbortSignal): Promise<Match[]> {
  const rows = await request<WireMatch[]>(`/v1/manager/matches/${encodeURIComponent(event)}`, { signal });
  return rows.map(row => ({
    key: `${event}_${row.matchType === 0 ? 'qm' : row.matchType === 1 ? 'em' : 'pm'}${row.matchNumber}`,
    label: `${row.matchType === 0 ? 'Qualification' : row.matchType === 1 ? 'Elimination' : 'Practice'} ${row.matchNumber}`,
    number: row.matchNumber, qualification: row.matchType === 0,
    // The legacy schedule does not confirm when an unfinished match starts.
    phase: row.finished ? 'Completed' : 'Upcoming',
    scouted: row.scouted, red: [row.team1, row.team2, row.team3], blue: [row.team4, row.team5, row.team6],
    scores: row.scores,
  }));
}

type WorkspaceKind = 'forms' | 'templates' | 'strategies';

export async function workspace<T>(kind: WorkspaceKind, signal?: AbortSignal) {
  const rows: Resource<T>[] = [];
  let skip: number | null = 0;
  while (skip !== null) {
    const page: { items: Resource<T>[]; nextSkip: number | null } =
      await request(`/v1/manager/workspace/${kind}?skip=${skip}`, { signal });
    rows.push(...page.items.filter(row => !row.deleted));
    skip = page.nextSkip;
  }
  return rows;
}

export function resourcePath(kind: WorkspaceKind, id: string) {
  return '/v1/manager/workspace/' + kind + '/' + encodeURIComponent(id);
}


export async function saveWorkspaceResource<T extends { id: string }>(
  kind: WorkspaceKind, value: T, revision: string, commandId: string,
) {
  return request<Resource<T>>(resourcePath(kind, value.id), {
    method: 'PUT',
    body: value,
    headers: { 'If-Match': JSON.stringify(revision), 'Idempotency-Key': commandId },
  });
}
