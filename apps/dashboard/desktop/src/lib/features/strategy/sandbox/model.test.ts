import { describe, expect, it } from 'vitest';
import {
	allianceStrength,
	averageStrength,
	generateSchedule,
	parseRoster,
	parseAssumedRatings,
	scheduleStrength,
	hypotheticalStandings,
	qualifiedMatches,
} from './model.ts';
import type { ScheduledMatch } from '#lib/data/model.ts';

describe('hypothetical schedules and lineups', () => {
	it('parses only unique positive integer team numbers', () => {
		expect(parseRoster('1, 2;3\n4 5 6')).toEqual([1, 2, 3, 4, 5, 6]);
		for (const invalid of [
			'1,1,2,3,4,5',
			'1,2,3,4,5,6.1',
			'1,2,3,4,5,0x10',
			'1,2,3,4,5',
		])
			expect(() => parseRoster(invalid)).toThrow();
	});
	it('validates explicit hypothetical ratings and accepts zero', () => {
		expect([...parseAssumedRatings('1 0\n2,12.5')]).toEqual([
			[1, 0],
			[2, 12.5],
		]);
		expect(() => parseAssumedRatings('1 0\n1 20')).toThrow();
		expect(() => parseAssumedRatings('1 -20')).toThrow();
		expect(() => parseAssumedRatings('1')).toThrow();
	});
	it('is reproducible, avoids duplicate stations and preserves exact appearances for any roster size', () => {
		for (const size of [6, 7, 10, 13, 24, 37])
			for (const matchesPerTeam of [1, 2, 6, 11]) {
				const teams = Array.from({ length: size }, (_, i) => i + 1);
				const matches = generateSchedule(teams, matchesPerTeam, 8033);
				expect(matches).toEqual(generateSchedule(teams, matchesPerTeam, 8033));
				const counts = new Map(teams.map((team) => [team, 0]));
				for (const match of matches) {
					const lineup = [...match.red, ...match.blue];
					expect(new Set(lineup).size).toBe(6);
					for (const team of lineup)
						if (!match.surrogateTeams.includes(team))
							counts.set(team, counts.get(team)! + 1);
				}
				expect([...counts.values()]).toEqual(teams.map(() => matchesPerTeam));
				expect(matches.length).toBe(Math.ceil((size * matchesPerTeam) / 6));
			}
	});
	it('keeps true zero distinct from missing and refuses partial lineup sums', () => {
		const ratings = new Map([
			[1, 0],
			[2, 20],
		]);
		expect(averageStrength([1, 2, 3], ratings)).toEqual({
			average: 10,
			known: 2,
			total: 3,
		});
		expect(allianceStrength([1, 2, 3], ratings)).toEqual({
			average: null,
			known: 2,
			total: 3,
		});
		expect(
			allianceStrength([1, 2, 3], new Map([...ratings, [3, 100]])),
		).toEqual({ average: 120, known: 3, total: 3 });
	});
	it('partner and opponent strength count each station and omit surrogate appearances', () => {
		const matches = [
			{ red: [1, 2, 3], blue: [4, 5, 6] },
			{ red: [1, 2, 4], blue: [3, 5, 6], surrogateTeams: [1] },
			{ red: [2, 3, 4], blue: [1, 5, 6] },
		];
		const strength = scheduleStrength(
			matches,
			1,
			new Map([
				[2, 10],
				[3, 20],
				[4, 30],
				[5, 40],
			]),
		);
		expect(strength).toMatchObject({
			appearances: 2,
			partners: { average: 70 / 3, known: 3, total: 4 },
			opponents: { average: 26, known: 5, total: 6 },
		});
	});
	it('excludes official playoff matches and malformed lineups, honors phase', () => {
		const match = {
			key: 'test',
			label: 'Q1',
			number: 1,
			red: [1, 2, 3],
			blue: [4, 5, 6],
			startTime: null,
			redStations: [],
			blueStations: [],
			level: 'qualification',
			phase: 'completed',
		} as ScheduledMatch;
		expect(
			qualifiedMatches(
				[
					match,
					{ ...match, level: 'elimination' },
					{ ...match, phase: 'upcoming' },
					{ ...match, blue: [1, 5, 6] },
				],
				'remaining',
			),
		).toEqual([{ ...match, phase: 'upcoming' }]);
	});
});

it('ranks a complete hypothetical schedule by modeled win fraction only, excluding surrogates and suppressing incomplete ranks', () => {
	const matches = generateSchedule([1, 2, 3, 4, 5, 6, 7], 3, 8033);
	const full = new Map(
		[1, 2, 3, 4, 5, 6, 7].map((team) => [team, 100] as const),
	);
	const rows = hypotheticalStandings(matches, full);
	expect(
		rows.every(
			(row) =>
				row.appearances === 3 &&
				row.ties === 3 &&
				row.winFraction === 0.5 &&
				row.rank === 1,
		),
	).toBe(true);
	const missing = new Map(full);
	missing.delete(7);
	const incomplete = hypotheticalStandings(matches, missing);
	expect(incomplete.every((row) => row.rank === null)).toBe(true);
	expect(incomplete.some((row) => row.modeled < row.appearances)).toBe(true);
});
