export class AppApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const problemMessages: Record<string, string> = {
  invalid_authentication_proof: 'Verify your Lovat account again to continue.',
  invalid_session: 'Verify your Lovat account again to continue.',
  session_expired: 'Verify your Lovat account again to continue.',
  session_revoked: 'Verify your Lovat account again to continue.',
  invalid_contact_message: 'Check the subject and message, then try again.',
  contact_unavailable: 'Lovat support is unavailable in the app right now. Your draft is saved.',
  rate_limited: 'Too many requests. Wait a moment and try again.',
  permission_denied: 'Your account does not have access to this information.',
  verification_required: 'Verify the team email to see scouting totals.',
};

export async function readAppData<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const code = body && typeof body === 'object' && 'code' in body && typeof body.code === 'string'
      ? body.code : 'request_failed';
    throw new AppApiError(response.status, code,
      Object.hasOwn(problemMessages, code) ? problemMessages[code] : 'Could not complete the Lovat request.');
  }
  if (!body || typeof body !== 'object' || !('data' in body)) {
    throw new AppApiError(502, 'invalid_response', 'Lovat returned an incomplete response.');
  }
  return body.data as T;
}

export function workspacePath(eventKey?: string) {
  const season = Number(/^(\d{4})[a-z]/i.exec(eventKey ?? '')?.[1]);
  return '/workspace' + (season >= 1992 && season <= 2200 ? '?season=' + season : '');
}
