import { afterEach, describe, expect, it, vi } from 'vitest';
import { lovatAPI, type ApiResponse } from './client.ts';
import { setSourceTeams, setSourceTournamentKeys } from './endpoints.ts';
afterEach(() => vi.restoreAllMocks());
function reply(status = 200, body = 'saved'): ApiResponse {
	return {
		status,
		ok: status === 200,
		body,
		headers: new Headers(),
		json: <T>() => JSON.parse(body) as T,
	};
}
describe('onboarding source settings contract', () => {
	it.each(['THIS_TEAM', 'ALL_TEAMS'] as const)(
		'sends an array for %s so the rewrite does not reject null',
		async (mode) => {
			const post = vi.spyOn(lovatAPI, 'post').mockResolvedValue(reply());
			await setSourceTeams(mode);
			expect(post).toHaveBeenCalledExactlyOnceWith(
				'/v1/manager/settings/teamsource',
				{ mode, teams: [] },
			);
		},
	);
	it('preserves explicitly selected team numbers and explicit empty selection', async () => {
		const post = vi.spyOn(lovatAPI, 'post').mockResolvedValue(reply());
		await setSourceTeams('SPECIFIC_TEAMS', [8033, 5940]);
		await setSourceTeams('SPECIFIC_TEAMS', []);
		expect(post).toHaveBeenNthCalledWith(1, '/v1/manager/settings/teamsource', {
			mode: 'SPECIFIC_TEAMS',
			teams: [8033, 5940],
		});
		expect(post).toHaveBeenNthCalledWith(2, '/v1/manager/settings/teamsource', {
			mode: 'SPECIFIC_TEAMS',
			teams: [],
		});
	});
	it('preserves the server error so the user can retry without losing their selection', async () => {
		vi.spyOn(lovatAPI, 'post').mockResolvedValue(
			reply(
				400,
				JSON.stringify({
					code: 'INVALID_INPUT',
					displayError: 'Choose valid source teams',
				}),
			),
		);
		await expect(setSourceTeams('ALL_TEAMS')).rejects.toThrow(
			'Choose valid source teams',
		);
	});
	it('sends selected tournament keys as the array expected by the next step', async () => {
		const post = vi.spyOn(lovatAPI, 'post').mockResolvedValue(reply());
		await setSourceTournamentKeys(['2026casnf']);
		expect(post).toHaveBeenCalledExactlyOnceWith(
			'/v1/manager/settings/tournamentsource',
			{ tournaments: ['2026casnf'] },
		);
	});
});
