import { it, expect, vi } from 'vitest';
const post = vi.hoisted(() => vi.fn());
vi.mock('#lib/api/client.ts', () => ({
	lovatAPI: { post },
	raise: () => {
		throw new Error('unavailable');
	},
}));
import { matchAnalysis } from './matchAnalysis.ts';
it('uses the selected event and match timeline rather than the season average', async () => {
	post.mockResolvedValue({
		ok: true,
		json: () => ({
			season: 2026,
			teams: {
				8033: {
					metrics: { totalFuelOutputted: { value: 999 } },
					timeline: [
						{
							matchKey: '2026casnf_qm12_2',
							tournamentKey: '2026casnf',
							metrics: {
								totalFuelOutputted: { value: 100, samples: 1, version: 1 },
							},
						},
						{
							matchKey: '2026casnf_qm13_5',
							tournamentKey: '2026casnf',
							metrics: {
								totalFuelOutputted: { value: 42, samples: 1, version: 1 },
							},
						},
					],
				},
			},
		}),
	});
	const result = await matchAnalysis(
		[8033, 5940],
		'2026casnf_qm13',
		'2026casnf',
	);
	expect(result[8033].totalFuelOutputted.value).toBe(42);
	expect(result[5940]).toEqual({});
});
