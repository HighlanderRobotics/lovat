import { describe, expect, it } from 'vitest';
import type {
	EventSchedule,
	ScheduledMatch,
	TeamSummary,
} from '#lib/data/model.ts';
import {
	buildRows,
	orderRows,
	toggleTeam,
	scatterPoints,
	trendSeries,
	csv,
} from './model.ts';

const team = (number: number, name = 'Team ' + number): TeamSummary => ({
	number,
	name,
	branding: {},
});
const roster = [team(1, '=unsafe'), team(2), team(3)];
function match(
	number: number,
	red: number | null,
	blue: number | null,
	extra: Partial<ScheduledMatch> = {},
): ScheduledMatch {
	return {
		key: '2026test_qm' + number,
		label: 'Q' + number,
		number,
		level: 'qualification',
		phase: 'completed',
		red: [1],
		blue: [2],
		redStations: [],
		blueStations: [],
		startTime: null,
		scores: {
			red: { score: red, auto: red },
			blue: { score: blue, auto: null },
		},
		...extra,
	};
}
function schedule(matches: ScheduledMatch[]): EventSchedule {
	return { eventId: '2026test', matches, breaks: [] };
}

describe('event team comparison', () => {
	it('keeps zeros, unknowns, chronological order, and latest four appearances separate', () => {
		const data = schedule([
			match(6, 110, 112),
			match(5, 0, 100),
			match(1, 80, 100),
			match(2, 40, 40),
			match(4, 100, 0),
			match(3, 50, 100),
		]);
		const [row] = buildRows(roster, [], '2026test', data);
		expect(row.observations.map((r) => r.number)).toEqual([1, 2, 3, 4, 5, 6]);
		expect(row.cells.allianceScore).toEqual({
			value: 380 / 6,
			samples: 6,
			eligible: 6,
		});
		expect(row.cells.recentScore).toEqual({
			value: 260 / 4,
			samples: 4,
			eligible: 4,
		});
		expect(row.cells.scoreChange.value).toBeCloseTo(260 / 4 - 380 / 6);
		expect(row.cells.winRate.value).toBe(25);
		expect(row.cells.scoreSpread.value).toBeGreaterThan(0);
	});
	it('does not replace missing scores with zero or skip missing appearances for the recent window', () => {
		const [row] = buildRows(
			roster,
			[],
			'2026test',
			schedule([
				match(1, 90, 100),
				match(2, 0, 0),
				match(3, null, null),
				match(4, 12, null),
				match(5, -1, 30),
			]),
		);
		expect(row.cells.allianceScore).toEqual({
			value: 34,
			samples: 3,
			eligible: 5,
		});
		expect(row.cells.recentScore).toEqual({
			value: 6,
			samples: 2,
			eligible: 4,
		});
		expect(row.cells.scoreChange.value).toBeNull();
		expect(row.cells.margin.samples).toBe(2);
		expect(row.cells.winRate).toEqual({ value: 25, samples: 2, eligible: 5 });
	});
	it('ignores future, playoffs, duplicated match keys, wrong event data, and ambiguous stations', () => {
		const data = schedule([
			match(1, 20, 30),
			match(1, 20, 30),
			match(2, 10, 0, { phase: 'upcoming' }),
			match(3, 50, 70, { level: 'elimination' }),
			match(4, 30, 50, { blue: [1, 2] }),
		]);
		const [row] = buildRows(roster, [], '2026test', data);
		expect(row.observations).toHaveLength(1);
		expect(
			buildRows(roster, [], '2026wrong', data)[0].observations,
		).toHaveLength(0);
	});
	it('joins only exact completed qualification stations in the active event and preserves known zero', () => {
		const rows = buildRows(
			roster,
			[],
			'2026test',
			schedule([
				match(1, 100, 50),
				match(2, 100, 80),
				match(3, 100, 80),
				match(4, 100, 80),
				match(5, 100, 80),
				match(6, 100, 80),
				match(7, 100, 80, { phase: 'upcoming' }),
			]),
			{
				eventId: '2026test',
				metricIds: ['totalPoints', 'immobileRoleShare', 'reportCoverage'],
				verifiedOnly: false,
				teams: {
					'1': {
						'2026test_qm1_0': {
							totalPoints: 0,
							immobileRoleShare: 0,
							reportCoverage: 1,
						},
						'2026test_qm2_0': {
							totalPoints: 50,
							immobileRoleShare: 20,
							reportCoverage: 1,
						},
						'2026test_qm3_0': { totalPoints: 60, reportCoverage: 1 },
						'2026test_qm4_0': { totalPoints: null },
						'2026test_qm5_0': { totalPoints: 80, reportCoverage: 1 },
						'2026test_qm6_0': { totalPoints: 100, reportCoverage: 1 },
						'2026test_qm7_0': { totalPoints: 1000, reportCoverage: 1 },
						'2026test_qm4_3': { totalPoints: 900, reportCoverage: 1 },
						'2026wrong_qm4_0': { totalPoints: 1000 },
					},
					'2': {},
					'3': {},
				},
			},
		);
		const [row, missing, unplayed] = rows;
		expect(row.cells['scout:totalPoints']).toEqual({
			value: 58,
			samples: 5,
			eligible: 6,
		});
		expect(row.cells['recent:totalPoints']).toEqual({
			value: 80,
			samples: 3,
			eligible: 4,
		});
		expect(row.cells['change:totalPoints']).toEqual({
			value: null,
			samples: 3,
			eligible: 4,
		});
		expect(row.cells['scout:immobileRoleShare']).toEqual({
			value: 10,
			samples: 2,
			eligible: 6,
		});
		expect(row.cells['scout:reportCoverage']).toEqual({
			value: (5 / 6) * 100,
			samples: 5,
			eligible: 6,
		});
		expect(missing.cells['scout:totalPoints']).toEqual({
			value: null,
			samples: 0,
			eligible: 6,
		});
		expect(missing.cells['scout:reportCoverage']).toEqual({
			value: 0,
			samples: 0,
			eligible: 6,
		});
		expect(unplayed.cells['scout:reportCoverage'].value).toBeNull();
		expect(
			trendSeries(rows, [1, 2], 'totalPoints').series.map((s) => s.values),
		).toEqual([
			[0, 50, 60, null, 80, 100],
			[null, null, null, null, null, null],
		]);
		expect(
			scatterPoints(rows, 'scout:totalPoints', 'allianceScore', [1]),
		).toEqual([{ label: '1 =unsafe', x: 58, y: 100, highlighted: true }]);
		expect(csv(rows, ['scout:totalPoints'])).toContain('1,"\'=unsafe",58,5,6');
	});
	it('does not merge event aliases, old event observations or unloaded metrics', () => {
		const data = schedule([
			match(1, 100, 50, { red: [8033, 9987], blue: [2] }),
		]);
		const teams = [team(8033), team(9987, '8033B')];
		const series = {
			eventId: '2026test',
			metricIds: ['totalPoints'],
			verifiedOnly: true,
			teams: {
				'8033': { '2026test_qm1_1': { totalPoints: 99 } },
				'9987': { '2026test_qm1_1': { totalPoints: 11 } },
			},
		};
		const rows = buildRows(teams, [], '2026test', data, series);
		expect(rows[0].cells['scout:totalPoints']).toEqual({
			value: null,
			samples: 0,
			eligible: 1,
		});
		expect(rows[1].cells['scout:totalPoints']).toEqual({
			value: 11,
			samples: 1,
			eligible: 1,
		});
		expect(rows[1].cells['scout:driverAbility']).toEqual({ value: null });
		expect(
			buildRows(teams, [], '2026test', data, {
				...series,
				eventId: '2026else',
			})[1].cells['scout:totalPoints'],
		).toEqual({ value: null });
	});

	it('sorts missing values last, permits pinning and filtering, and caps selection', () => {
		const rows = buildRows(
			roster,
			[],
			'2026test',
			schedule([match(1, 100, 50)]),
		);
		expect(
			orderRows(rows, 'allianceScore', false, [], false, '').map(
				(r) => r.team.number,
			),
		).toEqual([1, 2, 3]);
		expect(
			orderRows(rows, 'allianceScore', true, [3], true, '').map(
				(r) => r.team.number,
			),
		).toEqual([3, 2, 1]);
		expect(
			orderRows(rows, 'allianceScore', true, [], false, 'team 2').map(
				(r) => r.team.number,
			),
		).toEqual([2]);
		expect(toggleTeam([1, 2, 3, 4, 5], 6)).toEqual([1, 2, 3, 4, 5]);
		expect(toggleTeam([1, 2], 2)).toEqual([1]);
	});
	it('plots known pairs only and keeps explicit gaps in multi-team trends', () => {
		const rows = buildRows(
			roster,
			[],
			'2026test',
			schedule([match(1, 0, 20), match(2, null, 40)]),
		);
		expect(scatterPoints(rows, 'allianceScore', 'opponentScore', [1])).toEqual([
			{ label: '1 =unsafe', x: 0, y: 30, highlighted: true },
			{ label: '2 Team 2', x: 30, y: 0, highlighted: false },
		]);
		expect(trendSeries(rows, [1, 2, 3], 'score')).toEqual({
			labels: ['1', '2'],
			series: [
				{ label: '1', values: [0, null] },
				{ label: '2', values: [20, 40] },
				{ label: '3', values: [null, null] },
			],
		});
	});
	it('exports samples and blanks and guards names against formulas', () => {
		const rows = buildRows(
			roster,
			[],
			'2026test',
			schedule([match(1, 0, null)]),
		);
		expect(csv(rows, ['allianceScore'])).toContain('1,"\'=unsafe",0,1,1');
		expect(csv(rows, ['allianceScore'])).toContain('2,"Team 2",,0,1');
	});
});
