import { describe, expect, it } from 'vitest';
import type { RankSimulationMatch } from '@lovat/contracts';
import type { OfficialMatch } from '../forecast-history/model.ts';
import { calibrate, seedDistribution } from './distribution.ts';

function fixture(count = 50) {
	const observedAt = 1_800_000_000_000;
	const matches: RankSimulationMatch[] = [];
	const official: OfficialMatch[] = [];
	for (let i = 0; i < count + 2; i++) {
		const group = i % 4 < 2 ? 0 : 6;
		const strong: [number, number, number] = [group + 1, group + 2, group + 3];
		const weak: [number, number, number] = [group + 4, group + 5, group + 6];
		const red = i % 2 === 0 ? strong : weak,
			blue = i % 2 === 0 ? weak : strong;
		const completed = i < count;
		const redScore = completed ? (i % 2 === 0 ? 180 : 60) : null,
			blueScore = completed ? (i % 2 === 0 ? 60 : 180) : null;
		const key = '2026fixture_qm' + (i + 1);
		matches.push({
			key,
			number: i + 1,
			completed,
			outcome: completed ? (i % 2 === 0 ? 'red' : 'blue') : null,
			red: {
				teams: red,
				score: redScore,
				rankingPoints: completed ? (i % 2 === 0 ? 5 : 0) : null,
			},
			blue: {
				teams: blue,
				score: blueScore,
				rankingPoints: completed ? (i % 2 === 0 ? 0 : 5) : null,
			},
		});
		const start = observedAt + (i - count) * 600000 + (completed ? 0 : 600000);
		official.push({
			key,
			label: 'Q' + (i + 1),
			status: completed ? 'COMPLETED' : 'SCHEDULED',
			observedAt,
			scheduledAt: start,
			predictedStartAt: null,
			actualStartAt: completed ? start : null,
			postResultAt: completed ? start + 300000 : null,
			red,
			blue,
			redScore,
			blueScore,
		});
	}
	return { matches, official };
}
describe('official 2026 rank distribution', () => {
	it('requires independent chronological holdout, beats naïve baseline, and estimates conservative ties reproducibly', () => {
		const { matches, official } = fixture();
		const stats = seedDistribution(matches, official, {}, 1);
		expect(stats.validation.holdout).toBe(15);
		expect(stats.validation.brier).toBeLessThan(stats.validation.baselineBrier);
		expect(stats.validation.scoreMae).toBeLessThan(
			stats.validation.baselineScoreMae,
		);
		expect(stats.rows.find((r) => r.team === 1)).toMatchObject({
			topEight: [1, 1],
			firstSeed: [0, 1],
		});
		expect(stats.rows.find((r) => r.team === 4)).toMatchObject({
			firstSeed: [0, 0],
		});
		expect(stats.rows.find((r) => r.team === 4)?.topEight[0]).toBe(0);
		expect(stats.rows.find((r) => r.team === 4)?.topEight[1]).toBeGreaterThan(
			0,
		);
		expect(stats.rows.find((r) => r.team === 1)?.atRank).toHaveLength(12);
		expect(seedDistribution(matches, official, {}, 1)).toEqual(stats);
	});
	it('rejects missing timing, invalid official RP, unmatched rows and unsupported overrides', () => {
		const { matches, official } = fixture();
		expect(() => seedDistribution(matches, official.slice(1))).toThrow(
			'timing',
		);
		expect(() => seedDistribution(matches.slice(1), official)).toThrow(
			'missing',
		);
		const corrupt = structuredClone(matches);
		corrupt[0].red.rankingPoints = 7;
		expect(() => seedDistribution(corrupt, official)).toThrow('2026 rules');
		expect(() =>
			seedDistribution(matches, official, { [matches.at(-1)!.key]: 'tie' }),
		).toThrow('no support');
	});
	it('withholds when calibration/holdout are insufficient or posted results were not available before starts', () => {
		const short = fixture(25);
		expect(() => calibrate(short.matches, short.official)).toThrow(
			'More official results',
		);
		const full = fixture();
		const late = full.official.map((row) =>
			row.status === 'COMPLETED'
				? { ...row, postResultAt: row.observedAt }
				: row,
		);
		expect(() => calibrate(full.matches, late)).toThrow(
			'More official results',
		);
	});
	it('withholds in-progress or completed forecasts and does not invent official outcomes', () => {
		const { matches, official } = fixture();
		const live = structuredClone(official);
		live.at(-1)!.status = 'IN_PROGRESS';
		expect(() => seedDistribution(matches, live)).toThrow('in progress');
		expect(
			seedDistribution(
				matches.filter((m) => m.completed),
				official.filter((m) => m.status === 'COMPLETED'),
			),
		).toMatchObject({
			trials: 0,
			rows: [],
			reason: expect.stringContaining('complete'),
		});
		const corrupt = structuredClone(matches);
		corrupt[0].red.rankingPoints = null;
		expect(() => seedDistribution(corrupt, official)).toThrow(
			'missing ranking points',
		);
	});
});
