import { expect, test } from 'vitest';
import { picklistScores, rankedPicklistTeams } from './scoring.ts';
import { emptyPicklistWeights } from '#lib/picklists.ts';

test('changing weights puts the teams with better scores in the favored metric first', () => {
	const teams = [8033, 1678, 254];
	const reports = [
		{ team: 8033, metrics: { totalPoints: 200, autoPoints: 20 } },
		{ team: 1678, metrics: { totalPoints: 150, autoPoints: 50 } },
	];
	const byTotal = picklistScores(
		teams,
		{ 'Total Points': 10, 'Auto Points': 0 },
		reports,
	);
	const byAuto = picklistScores(
		teams,
		{ 'Total Points': 0, 'Auto Points': 10 },
		reports,
	);
	expect(rankedPicklistTeams(teams, byTotal)).toEqual([8033, 1678, 254]);
	expect(rankedPicklistTeams(teams, byAuto)).toEqual([1678, 8033, 254]);
	expect(teams).toEqual([8033, 1678, 254]);
});

test('weighted rankings put unscored teams last and break ties by team number', () => {
	expect(
		rankedPicklistTeams([8033, 5940, 1678, 254, 114], {
			8033: 10,
			5940: -1,
			1678: 10,
			254: NaN,
		}),
	).toEqual([1678, 8033, 5940, 114, 254]);
});

test('new picklists have no active weights or implicit scores', () => {
	const weights = emptyPicklistWeights();
	expect(Object.values(weights)).toEqual(Array(16).fill(0));
	expect(picklistScores([8033, 1678], weights)).toEqual({
		8033: undefined,
		1678: undefined,
	});
});
