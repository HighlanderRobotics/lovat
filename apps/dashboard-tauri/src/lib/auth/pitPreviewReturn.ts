// A staging-only Team Lookup link can survive sign-in without storing a
// user-supplied redirect URL or changing the OAuth callback.
const origin = 'https://lovat-dashboard-staging.up.railway.app';
const path = '/dashboard/team-lookup';
export const demoPitFormId = 'staging-demo-pit-scouting';
const target = `${path}?team=8033&workspaceForm=${demoPitFormId}`;
const storageKey = 'lovat.staging.pit-preview-return';
const ttl = 15 * 60_000;

export function rememberPitPreview(
	url: URL,
	storage: Pick<Storage, 'setItem'>,
	now = Date.now(),
) {
	if (
		url.origin === origin &&
		url.pathname === path &&
		url.searchParams.get('team') === '8033' &&
		url.searchParams.get('workspaceForm') === demoPitFormId
	)
		storage.setItem(storageKey, String(now + ttl));
}

export function takePitPreview(
	currentOrigin: string,
	storage: Pick<Storage, 'getItem' | 'removeItem'>,
	now = Date.now(),
) {
	if (currentOrigin !== origin) return undefined;
	const expires = Number(storage.getItem(storageKey));
	storage.removeItem(storageKey);
	return Number.isFinite(expires) && expires > now && expires <= now + ttl
		? target
		: undefined;
}

export function pendingPitPreview() {
	try {
		return takePitPreview(location.origin, sessionStorage);
	} catch {
		return undefined;
	}
}
