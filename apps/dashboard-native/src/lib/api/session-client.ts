import { Platform } from 'react-native';
import { apiOrigin } from '../api-origin';
import { AppApiError, readAppData } from '../app-api-contract';
import { accessToken, readAppSession } from '../auth/auth';

export async function requestApp<T>(path: string, profileId: string, options: {
  method?: 'GET' | 'POST'; body?: unknown; key?: string; signal?: AbortSignal;
} = {}): Promise<T> {
  const binding = await readAppSession(profileId);
  const token = binding && await accessToken();
  if (!token) throw new AppApiError(401, 'invalid_session', 'Verify your Lovat account again to continue.');

  const { body, key, method = 'GET', signal } = options;
  return readAppData(await fetch(apiOrigin + '/v2/app' + path, {
    method, signal,
    ...(Platform.OS === 'web' ? { credentials: 'omit', redirect: 'error', cache: 'no-store' } as const : {}),
    headers: {
      Authorization: 'Bearer ' + token,
      'X-Lovat-Session': binding,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }));
}
