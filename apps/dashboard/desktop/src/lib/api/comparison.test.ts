import { beforeEach, describe, expect, it, vi } from 'vitest';
const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('#lib/api/client.ts', () => ({
	lovatAPI: { post },
	raise: () => {
		throw new Error('unavailable');
	},
}));
import { readRobotSeries } from './comparison.ts';
import { metricCategories } from '#lib/metrics.ts';
const valid = (value: unknown, samples: number) => ({ value, samples });
const point = (
	matchKey: string,
	metrics: Record<string, unknown>,
	tournamentKey = '2026test',
) => ({ matchKey, tournamentKey, metrics });
beforeEach(() => post.mockReset());

describe('authenticated batched robot series', () => {
	it('requests exact event scope, canonical game version, roster and narrowed reliability', async () => {
		post.mockResolvedValue({
			ok: true,
			json: () => ({
				season: 2026,
				teams: {
					'8033': {
						timeline: [
							point('2026test_qm1_0', {
								totalPoints: valid(0, 1),
								robotRole: valid({ IMMOBILE: 0, CYCLING: 1 }, 1),
								rawLovatScore: valid(0, 1),
							}),
						],
					},
					'9987': {
						timeline: [
							point('2026test_qm2_3', {
								totalPoints: valid(null, 0),
								robotRole: valid({ IMMOBILE: 0, CYCLING: 0 }, 1),
								rawLovatScore: valid(0, 0),
							}),
						],
					},
					'1': {
						timeline: [point('2026test_qm1_1', { totalPoints: valid(200, 1) })],
					},
				},
			}),
		});
		const series = await readRobotSeries(
			'2026test',
			[9987, 8033, 8033],
			['totalPoints', 'immobileRoleShare', 'reportCoverage'],
			true,
		);
		expect(post).toHaveBeenCalledTimes(1);
		expect(post).toHaveBeenCalledWith('/v3/analysis', {
			teams: [8033, 9987],
			metrics: ['robotRole', 'rawLovatScore', 'totalPoints'],
			season: 2026,
			gameVersion: 1,
			timeline: true,
			sources: { tournamentKeys: ['2026test'] },
			reliability: ['VERIFIED'],
		});
		expect(series.teams).toEqual({
			'8033': {
				'2026test_qm1_0': {
					totalPoints: 0,
					immobileRoleShare: 0,
					reportCoverage: 1,
				},
			},
			'9987': {
				'2026test_qm2_3': {
					totalPoints: null,
					immobileRoleShare: null,
					reportCoverage: null,
				},
			},
		});
	});
	it('drops extra event, practice, invalid station and duplicate keys, and unknown samples', async () => {
		post.mockResolvedValue({
			ok: true,
			json: () => ({
				season: 2026,
				teams: {
					'1': {
						timeline: [
							point('2026test_qm1_0', { totalPoints: valid(12, 1) }),
							point('2026test_qm1_0', { totalPoints: valid(100, 1) }),
							point('2026test_qm2_0', { totalPoints: valid(0, 0) }),
							point('2026test_qm3_0', { totalPoints: valid(99, 2) }),
							point('2026test_qm4_0', { totalPoints: valid('19', 1) }),
							point(
								'2026test_qm5_0',
								{ totalPoints: valid(100, 1) },
								'2026wrong',
							),
							point('2026test_pm6_0', { totalPoints: valid(100, 1) }),
							point('2026test_em2_0', { totalPoints: valid(100, 1) }),
							point('2026test_qm7_6', { totalPoints: valid(100, 1) }),
							point('2026test_qm8_0', { totalPoints: valid(0, 1) }),
						],
					},
				},
			}),
		});
		const series = await readRobotSeries('2026test', [1], ['totalPoints']);
		expect(series.teams['1']).toEqual({
			'2026test_qm2_0': { totalPoints: null },
			'2026test_qm3_0': { totalPoints: null },
			'2026test_qm4_0': { totalPoints: null },
			'2026test_qm8_0': { totalPoints: 0 },
		});
		expect(post.mock.calls[0][1].reliability).toEqual([
			'VERIFIED',
			'UNVERIFIED',
		]);
	});
	it('rejects unknown metrics, oversized roster, wrong year and excessive columns without network calls', async () => {
		await expect(
			readRobotSeries('2027test', [1], ['totalPoints']),
		).rejects.toThrow();
		await expect(
			readRobotSeries(
				'2026test',
				Array.from({ length: 101 }, (_, i) => i + 1),
				['totalPoints'],
			),
		).rejects.toThrow();
		await expect(
			readRobotSeries('2026test', [1], ['invalid']),
		).rejects.toThrow();
		expect(post).not.toHaveBeenCalled();
	});
	it('does not display errors or incomplete data as zero coverage', async () => {
		post.mockResolvedValueOnce({ ok: false });
		await expect(
			readRobotSeries('2026test', [1], ['reportCoverage']),
		).rejects.toThrow('unavailable');
		post.mockResolvedValueOnce({
			ok: true,
			json: () => ({ season: 2026, teams: {} }),
		});
		await expect(
			readRobotSeries('2026test', [1], ['reportCoverage']),
		).rejects.toThrow('incomplete');
	});
});
