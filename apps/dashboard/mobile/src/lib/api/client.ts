import { accessToken, expireRejectedToken } from '../auth/auth';
import { browserMode, browserRequest } from '../browser/browser-preview';
import { apiOrigin } from '../api-origin';
import { ApiError, NetworkError } from '../request-error';

let teamContext: string | undefined;
let teamGeneration = 0;
let refreshingTeam = false;
let teamChanged: (() => void) | undefined;

export function setTeamContext(next: string | undefined) {
  if (next !== teamContext || refreshingTeam) teamGeneration++;
  teamContext = next;
  refreshingTeam = false;
}
export function observeTeamContext(callback: () => void) {
  teamChanged = callback;
  return () => { if (teamChanged === callback) teamChanged = undefined; };
}
function requestTeamReload() {
  if (!refreshingTeam) {
    refreshingTeam = true;
    teamGeneration++;
    teamChanged?.();
  }
}

export async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal; headers?: Record<string, string> } = {},
): Promise<T> {
  const profileRead = path === '/v1/manager/profile' && (!options.method || options.method === 'GET');
  const started = teamGeneration;
  const context = teamContext;
  if (refreshingTeam && !profileRead) throw new ApiError(409, 'Reloading the active team.');
  if (browserMode === 'preview'  || browserMode === 'disabled') {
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
  if (started !== teamGeneration && !profileRead) throw new ApiError(409, 'Your active team changed.');
  if (browserMode === 'authenticated' && (!path.startsWith('/') || path.startsWith('//') || path.includes('\\'))) {
    throw new ApiError(400, 'Invalid Lovat API path.');
  }
  let response: Response;
  try {
    response = await fetch(apiOrigin + path, {
      method, signal,
      ...(browserMode === 'authenticated' ? { credentials: 'omit', redirect: 'error' } as const : {}),
      headers: { Authorization: 'Bearer ' + token, ...(browserMode === 'native' ? { 'X-Lovat-Error-Format': 'json-v1' } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers, ...(context ? { 'X-Lovat-Team-Context': context } : {}) },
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
    if (response.status === 409 && typeof data === 'object' && data && 'code' in data && data.code === 'TEAM_CONTEXT_CHANGED') requestTeamReload();
    if (response.status === 401) await expireRejectedToken(token);
    const message = typeof data === 'object' && data && 'message' in data && typeof data.message === 'string'
      ? data.message : 'Could not complete this request.';
    throw new ApiError(response.status, message);
  }
  if (path === '/v1/manager/team-switch' && method === 'POST') requestTeamReload();
  if (started !== teamGeneration && !profileRead && path !== '/v1/manager/team-switch') throw new ApiError(409, 'Your active team changed.');
  return data as T;
}
