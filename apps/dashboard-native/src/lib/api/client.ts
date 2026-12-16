import { accessToken, expireRejectedToken } from '../auth/auth';
import { browserMode, browserRequest } from '../browser/browser-preview';
import { apiOrigin } from '../api-origin';
import { ApiError, NetworkError } from '../request-error';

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
