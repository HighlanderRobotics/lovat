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
	it('uses only ranked known scout values, with no invented sample count', () => {
		const rows = buildRows(roster, [], '2026test', undefined, {
			totalPoints: [{ team: 1, name: 'Team 1', value: 0, rank: 1 }],
		});
		expect(rows[0].cells['scout:totalPoints']).toEqual({ value: 0 });
		expect(rows[1].cells['scout:totalPoints']).toEqual({ value: null });
		expect(rows[2].cells.allianceScore.value).toBeNull();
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
