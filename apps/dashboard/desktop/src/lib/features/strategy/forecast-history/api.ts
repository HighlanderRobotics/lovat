import { lovatAPI as api, raise } from '#lib/api/client.ts';
import type { UserSummary } from '#lib/data/model.ts';
import { forecastPartition, parseOfficialSchedule } from './model.ts';

/** Resolve the actual authenticated profile and current API team before every
 * read/capture. A switched or no-longer-valid account never opens former rows.
 * Only public official scores and times are retained; private sources are
 * neither requested nor persisted as part of a forecast. */
export async function loadForecastContext(user: UserSummary, event: string) {
	const base = api.baseUrl;
	const profileResult = await api.get('/v1/manager/profile');
	if (!profileResult.ok) raise(profileResult, 'Your account is unavailable.');
	const profile = profileResult.json<{
		id?: unknown;
		email?: unknown;
		team?: { team?: { number?: unknown } };
	}>();
	const team = profile?.team?.team?.number;
	if (
		!user.team ||
		!user.role ||
		typeof profile?.id !== 'string' ||
		!profile.id ||
		team !== user.team ||
		typeof profile.email !== 'string' ||
		profile.email.toLowerCase() !== user.email.toLowerCase()
	)
		throw new Error('The active team or account changed. Refresh to continue.');
	const response = await api.get(
		'/v1/manager/matches/' + encodeURIComponent(event),
		{ includeForecastTiming: 'true' },
	);
	if (!response.ok) raise(response, 'Official match timing unavailable.');
	if (base !== api.baseUrl)
		throw new Error('The API changed. Refresh to continue.');
	return {
		partition: forecastPartition(base, profile.id, user.team, event),
		matches: parseOfficialSchedule(response.json()),
	};
}
