// A staging-only Team Lookup link can survive sign-in without storing a
// user-supplied redirect URL or changing the OAuth callback.
const origin = 'https://lovat-dashboard-staging.up.railway.app';
const path = '/dashboard/team-lookup';
export const demoPitFormId = 'staging-demo-pit-scouting';
const validTeam = /^[1-9]\d{0,5}$/;
const target = (team: string) =>
	`${path}?team=${team}&workspaceForm=${demoPitFormId}`;
const storageKey = 'lovat.staging.pit-preview-return';
const ttl = 15 * 60_000;

export function rememberPitPreview(
	url: URL,
	storage: Pick<Storage, 'setItem'>,
	now = Date.now(),
) {
	const team = url.searchParams.get('team') ?? '';
	if (
		url.origin === origin &&
		url.pathname === path &&
		validTeam.test(team) &&
		url.searchParams.get('workspaceForm') === demoPitFormId
	)
		storage.setItem(storageKey, `${team}:${now + ttl}`);
}

export function takePitPreview(
	currentOrigin: string,
	storage: Pick<Storage, 'getItem' | 'removeItem'>,
	now = Date.now(),
) {
	if (currentOrigin !== origin) return undefined;
	const [team, timestamp] = (storage.getItem(storageKey) ?? '').split(':');
	const expires = Number(timestamp);
	storage.removeItem(storageKey);
	return team &&
		validTeam.test(team) &&
		Number.isFinite(expires) &&
		expires > now &&
		expires <= now + ttl
		? target(team)
		: undefined;
}

export function pendingPitPreview() {
	try {
		return takePitPreview(location.origin, sessionStorage);
	} catch {
		return undefined;
	}
}
