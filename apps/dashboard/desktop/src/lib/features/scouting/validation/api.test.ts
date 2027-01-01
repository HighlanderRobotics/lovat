import { beforeEach, describe, expect, it, vi } from 'vitest';
const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('#lib/api/client.ts', () => ({
	lovatAPI: { get, post },
	raise: () => {
		throw new Error('unavailable');
	},
}));
vi.mock('#lib/api/endpoints.ts', () => ({ getMatches: vi.fn() }));
import { matchEstimates, matchObservations } from './api.ts';
import type { ValidationMatch } from './model.ts';
const match: ValidationMatch = {
	key: '2026test_qm1',
	label: 'Q1',
	number: 1,
	completed: true,
	red: [
		{ team: 100, key: '2026test_qm1_0', ownReports: 1, externalReports: 0 },
	],
	blue: [
		{ team: 200, key: '2026test_qm1_3', ownReports: 0, externalReports: 1 },
	],
};
beforeEach(() => {
	get.mockReset();
	post.mockReset();
});
describe('scope-aware validation reads', () => {
	it('requests only the active event and exact station match keys, skipping wrong or missing metrics', async () => {
		post.mockResolvedValue({
			ok: true,
			json: () => ({
				season: 2026,
				teams: {
					'100': {
						timeline: [
							{
								tournamentKey: 'other',
								matchKey: '2026test_qm1_0',
								metrics: { rawLovatScore: { value: 900, samples: 1 } },
							},
							{
								tournamentKey: '2026test',
								matchKey: '2026test_qm0_0',
								metrics: { rawLovatScore: { value: 77, samples: 1 } },
							},
							{
								tournamentKey: '2026test',
								matchKey: '2026test_qm1_0',
								metrics: { rawLovatScore: { value: 0, samples: 1 } },
							},
						],
					},
					'200': {
						timeline: [
							{
								tournamentKey: '2026test',
								matchKey: '2026test_qm1_3',
								metrics: { rawLovatScore: { value: 0, samples: 0 } },
							},
						],
					},
				},
			}),
		});
		expect(await matchEstimates('2026test', match)).toEqual(
			new Map([['2026test_qm1_0', { points: 0, samples: 1 }]]),
		);
		expect(post).toHaveBeenCalledWith(
			'/v3/analysis',
			expect.objectContaining({
				sources: { tournamentKeys: ['2026test'] },
				matchKeys: ['2026test_qm1_0', '2026test_qm1_3'],
				metrics: ['rawLovatScore'],
			}),
		);
	});
	it('does not request the 2026 metrics for other seasons', async () => {
		expect(await matchEstimates('2025test', match)).toEqual(new Map());
		expect(post).not.toHaveBeenCalled();
	});
	it('keeps successful observations while disclosing unavailable stations', async () => {
		get.mockImplementation(async (path: string) =>
			path.endsWith('_0')
				? {
						ok: true,
						json: () => [
							{
								uuid: 'r1',
								scouter: { name: 'Scouter from 77', sourceTeamNumber: 77 },
								notes: 'Observed contact defense',
							},
							{ uuid: 'r2', scouter: { name: 'Scout' }, notes: ' ' },
						],
					}
				: { ok: false },
		);
		expect(await matchObservations(match)).toEqual({
			partial: true,
			rows: [
				{
					id: 'r1',
					team: 100,
					scouter: 'Scouter from 77',
					sourceTeam: 77,
					note: 'Observed contact defense',
					issue: '',
					reliability: undefined,
				},
			],
		});
	});
});
