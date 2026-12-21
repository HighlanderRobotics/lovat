import { lovatAPI as api, raise, type ApiResponse } from '#lib/api/client.ts';
import type { AllianceAction, ScoutingAlliance } from './model.ts';

const path = '/v1/manager/scoutingalliance';

function parse(response: ApiResponse, expectedTeam: number) {
	if (!response.ok) raise(response, 'Could not load scouting alliances.');
	const data = response.json<{ data: ScoutingAlliance }>().data;
	if (data?.ownTeamNumber !== expectedTeam || !Array.isArray(data.teams))
		throw new Error(
			'The alliance belongs to a different team or is unavailable.',
		);
	return data;
}

/** Never persist partner schedules/contact details as a Dashboard snapshot. */
export async function readAlliance(tournamentKey: string, teamNumber: number) {
	return parse(
		await api.resource(
			'GET',
			path + '?' + new URLSearchParams({ tournamentKey }),
		),
		teamNumber,
	);
}

export async function updateAlliance(
	tournamentKey: string,
	teamNumber: number,
	action: AllianceAction,
) {
	return parse(await api.post(path, action, { tournamentKey }), teamNumber);
}
