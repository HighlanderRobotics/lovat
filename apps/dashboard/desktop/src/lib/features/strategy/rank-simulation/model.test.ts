import { describe, expect, it } from 'vitest';
import type { RankSimulationMatch } from '@lovat/contracts';
import {
	focusedTeamScenarios,
	matchRankImpacts,
	simulateRanks,
} from './model.ts';

const fixture = (
	key: string,
	extra: Partial<RankSimulationMatch> = {},
): RankSimulationMatch => ({
	key,
	number: 1,
	completed: false,
	outcome: 'red',
	red: { teams: [1, 2, 3], score: 200, rankingPoints: 1 },
	blue: { teams: [4, 5, 6], score: 190, rankingPoints: 0 },
	...extra,
});
const ranks = (matches: RankSimulationMatch[], overrides = {}) =>
	simulateRanks(matches, overrides).rows;
describe('RankSim scenario aggregation', () => {
	it('recalculates immediately when several outcomes change and reset restores the baseline', () => {
		const matches = [fixture('m1'), fixture('m2')];
		const base = ranks(matches);
		expect(base[0]).toMatchObject({
			teamNumber: 1,
			rankingPoints: 8,
			wins: 2,
			rank: 1,
		});
		const changed = ranks(matches, { m1: 'blue', m2: 'blue' });
		expect(changed[0]).toMatchObject({
			teamNumber: 4,
			rankingPoints: 6,
			wins: 2,
			rank: 1,
		});
		expect(changed.find((r) => r.teamNumber === 1)).toMatchObject({
			rankingPoints: 2,
			losses: 2,
		});
		expect(ranks(matches)).toEqual(base);
		expect(
			ranks(matches, { m1: 'tie' }).find((r) => r.teamNumber === 1),
		).toMatchObject({ rankingPoints: 6, ties: 1, wins: 1 });
	});
	it('uses recorded official RP and cannot change played matches', () => {
		const final = fixture('m1', {
			completed: true,
			outcome: 'blue',
			red: { teams: [1, 2, 3], score: 120, rankingPoints: 0 },
			blue: { teams: [4, 5, 6], score: 150, rankingPoints: 5 },
		});
		const result = ranks([final], { m1: 'red' });
		expect(result[0]).toMatchObject({
			teamNumber: 4,
			rankingPoints: 5,
			wins: 1,
		});
		expect(result.find((r) => r.teamNumber === 1)).toMatchObject({
			rankingPoints: 0,
			losses: 1,
		});
	});
	it('excludes surrogates and records disqualified participants separately', () => {
		const result = ranks([
			fixture('m1', {
				completed: true,
				surrogateTeams: [1],
				disqualifiedTeams: [2],
			}),
		]);
		expect(result.find((r) => r.teamNumber === 1)).toMatchObject({
			rank: null,
			played: 0,
		});
		expect(result.find((r) => r.teamNumber === 2)).toMatchObject({
			rankingPoints: 0,
			losses: 1,
		});
	});
	it('does not assign ranks to unmodeled matches; manual outcomes show partial RP without inventing bonus points', () => {
		const match = fixture('m1', {
			outcome: null,
			red: { teams: [1, 2, 3], score: null, rankingPoints: null },
			blue: { teams: [4, 5, 6], score: null, rankingPoints: null },
		});
		expect(simulateRanks([match]).rows.every((r) => r.rank === null)).toBe(
			true,
		);
		const result = simulateRanks([match], { m1: 'red' });
		expect(result.incompleteMatches).toBe(1);
		expect(result.rows[0]).toMatchObject({
			teamNumber: 1,
			rankingPoints: 3,
			missing: 1,
			wins: 1,
		});
	});
});

it('ranks by average RP instead of total RP when eligible match counts differ', () => {
	const first = fixture('m1', {
		red: { teams: [1, 2, 3], score: 100, rankingPoints: 0 },
		blue: { teams: [4, 5, 6], score: 90, rankingPoints: 2 },
	});
	const second = fixture('m2', {
		outcome: 'blue',
		red: { teams: [1, 7, 8], score: 80, rankingPoints: 0 },
		blue: { teams: [9, 10, 11], score: 120, rankingPoints: 0 },
	});
	const result = ranks([first, second]);
	const one = result.find((r) => r.teamNumber === 1)!;
	const four = result.find((r) => r.teamNumber === 4)!;
	expect(one.rankingPoints).toBe(3);
	expect(four.rankingPoints).toBe(2);
	expect(four.rank).toBeLessThan(one.rank!);
});

describe('RankSim match sensitivity', () => {
	it('compares all outcomes while retaining other overrides and excluding completed matches', () => {
		const matches = [
			fixture('m1'),
			fixture('m2'),
			fixture('m3', { completed: true }),
		];
		const overrides = Object.freeze({ m2: 'blue' as const });
		const impacts = matchRankImpacts(matches, overrides, 1);
		expect([...impacts.keys()]).toEqual(['m1', 'm2']);
		const sensitivity = impacts.get('m1')!;
		for (const outcome of ['red', 'tie', 'blue'] as const) {
			const expected = simulateRanks(matches, {
				...overrides,
				m1: outcome,
			}).rows.find((row) => row.teamNumber === 1)?.rank;
			expect(sensitivity[outcome]).toEqual(expected);
		}
		expect(sensitivity.spread).toBeGreaterThan(0);
		expect(sensitivity.best).toBe(
			Math.min(sensitivity.red, sensitivity.tie, sensitivity.blue),
		);
		expect(sensitivity.worst).toBe(
			Math.max(sensitivity.red, sensitivity.tie, sensitivity.blue),
		);
		expect(overrides).toEqual({ m2: 'blue' });
	});

	it('includes other teams’ matches and does not invent a rank for an absent or surrogate-only team', () => {
		const matches = [
			fixture('m1'),
			fixture('m2', {
				red: { teams: [7, 8, 9], score: 120, rankingPoints: 0 },
			}),
		];
		expect(matchRankImpacts(matches, {}, 1).has('m2')).toBe(true);
		expect(matchRankImpacts(matches, {}, 999).size).toBe(0);
		expect(
			matchRankImpacts([fixture('m1', { surrogateTeams: [1] })], {}, 1).size,
		).toBe(0);
	});
});

describe('Focused team stress tests', () => {
	it('preserves unrelated overrides and skips completed and surrogate matches', () => {
		const matches = [
			fixture('red'),
			fixture('blue', {
				red: { teams: [4, 5, 6], score: 200, rankingPoints: 1 },
				blue: { teams: [1, 2, 3], score: 190, rankingPoints: 0 },
			}),
			fixture('other', {
				red: { teams: [7, 8, 9], score: 120, rankingPoints: 0 },
			}),
			fixture('completed', { completed: true }),
			fixture('surrogate', { surrogateTeams: [1] }),
		];
		const overrides = { other: 'tie' } as const;
		const [wins, ties, losses] = focusedTeamScenarios(matches, overrides, 1);
		expect(wins.overrides).toEqual({ other: 'tie', red: 'red', blue: 'blue' });
		expect(ties.overrides).toEqual({ other: 'tie', red: 'tie', blue: 'tie' });
		expect(losses.overrides).toEqual({
			other: 'tie',
			red: 'blue',
			blue: 'red',
		});
		expect(wins.changedMatches).toBe(2);
		expect(wins.rankingPoints).toBeGreaterThan(losses.rankingPoints!);
		expect(focusedTeamScenarios(matches, overrides, 100)).toEqual([]);
		expect(overrides).toEqual({ other: 'tie' });
	});
});
