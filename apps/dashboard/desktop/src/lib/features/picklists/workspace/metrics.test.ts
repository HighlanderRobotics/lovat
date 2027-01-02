import { describe, expect, it } from 'vitest';
import type {
	EventSchedule,
	ScheduledMatch,
	TeamSummary,
} from '#lib/data/model.ts';
import type { RobotSeries } from '#lib/api/comparison-types.ts';
import {
	buildPicklistMetricRows,
	picklistMetricGroups,
	picklistMetricHeading,
	normalizePicklistColumns,
	defaultPicklistColumns,
	filterPicklistRows,
	scorePicklistRows,
	picklistMetricCsv,
	parsePicklistTeamCsv,
} from './metrics.ts';
const roster: TeamSummary[] = [1, 2, 3].map((number) => ({
	number,
	name: number === 1 ? '=unsafe' : 'Team ' + number,
	branding: {},
}));
const eventId = '2026test';
const matches: ScheduledMatch[] = [1, 2, 3, 4, 5].map((number) => ({
	key: eventId + '_qm' + number,
	label: 'Q' + number,
	number,
	level: 'qualification',
	phase: 'completed',
	red: [1],
	blue: [2],
	redStations: [],
	blueStations: [],
	startTime: null,
	scores: { red: { score: 10, auto: null }, blue: { score: 0, auto: null } },
}));
const schedule: EventSchedule = { eventId, matches, breaks: [] };
const series: RobotSeries = {
	eventId,
	verifiedOnly: true,
	metricIds: ['totalPoints'],
	teams: {
		'1': {
			'2026test_qm1_0': { totalPoints: 10 },
			'2026test_qm3_0': { totalPoints: 0 },
			'2026test_qm5_0': { totalPoints: 20 },
		},
		'2': {},
	},
};
const rows = buildPicklistMetricRows(roster, [], eventId, schedule, series, 3);
describe('picklist metrics', () => {
	it('separates metric header name and statistic without trailing rating scale', () => {
		expect(picklistMetricHeading('median:defenseEffectiveness')).toEqual({
			name: 'Defense effectiveness',
			statistic: 'Median',
		});
		expect(picklistMetricHeading('recent:defenseEffectiveness')).toEqual({
			name: 'Defense effectiveness',
			statistic: 'Recent',
		});
		expect(picklistMetricHeading('consistency:defenseEffectiveness')).toEqual({
			name: 'Defense effectiveness',
			statistic: 'Std dev',
		});
		expect(picklistMetricHeading('official:max:allianceScore')).toEqual({
			name: 'Alliance score',
			statistic: 'Max',
		});
		expect(picklistMetricHeading('rp')).toBeUndefined();
	});
	it('groups metric variants and calculates median, minimum and maximum from actual known observations', () => {
		const group = picklistMetricGroups('scouting').find(
			(g) => g.id === 'totalPoints',
		)!;
		expect(group.options.map((o) => o.label)).toContain('Median');
		expect(rows[0].cells['median:totalPoints']).toEqual({
			value: 10,
			samples: 3,
			eligible: 5,
		});
		expect(rows[0].cells['min:totalPoints'].value).toBe(0);
		expect(rows[0].cells['max:totalPoints'].value).toBe(20);
		expect(rows[1].cells['median:totalPoints'].value).toBeNull();
		expect(rows[2].cells['max:totalPoints'].value).toBeNull();
		expect(rows[0].cells['official:median:allianceScore'].value).toBe(10);
		expect(rows[0].cells['official:min:opponentScore'].value).toBe(0);
		expect(rows[0].cells['official:max:allianceAuto'].value).toBeNull();
	});

	it('keeps recent chronological windows, real zero, coverage, and unknown distinct', () => {
		expect(rows[0].cells['recent:totalPoints']).toEqual({
			value: 10,
			samples: 2,
			eligible: 3,
		});
		expect(rows[0].cells['coverage:totalPoints']).toEqual({
			value: 60,
			samples: 3,
			eligible: 5,
		});
		expect(rows[0].cells['consistency:totalPoints'].value).toBeCloseTo(
			Math.sqrt(200 / 3),
		);
		expect(rows[0].cells['change:totalPoints'].value).toBeNull();
		expect(rows[1].cells['samples:totalPoints'].value).toBe(0);
		expect(rows[2].cells['samples:totalPoints'].value).toBeNull();
		expect(
			buildPicklistMetricRows(roster, [], eventId, schedule, {
				...series,
				eventId: 'other',
			})[0].cells['coverage:totalPoints'].value,
		).toBeNull();
	});
	it('allows 3–5 recent appearances but never collapses missing windows', () => {
		expect(
			buildPicklistMetricRows(roster, [], eventId, schedule, series, 5)[0]
				.cells['recent:totalPoints'].eligible,
		).toBe(5);
		expect(
			buildPicklistMetricRows(roster, [], eventId, schedule, series, 99)[0]
				.cells['recent:totalPoints'].eligible,
		).toBe(5);
	});
	it('validates columns and preserves order', () => {
		expect(
			normalizePicklistColumns(['rank', 'bogus', 'rank', 'played']),
		).toEqual(['rank', 'played']);
		expect(normalizePicklistColumns(defaultPicklistColumns)).toEqual(
			defaultPicklistColumns,
		);
	});
	it('filters pins, tiers and DNP and keeps missing scores last', () => {
		expect(
			filterPicklistRows(rows, {
				sort: 'scout:totalPoints',
				ascending: true,
				pinned: [3],
			}).map((r) => r.team.number),
		).toEqual([3, 1, 2]);
		expect(
			filterPicklistRows(rows, {
				dnp: [1],
				dnpMode: 'exclude',
				tier: 'A',
				tiers: { 2: 'A', 3: 'B' },
			}).map((r) => r.team.number),
		).toEqual([2]);
	});
	it('ranks only on explicitly weighted known data and rejects invalid formulas', () => {
		expect(
			scorePicklistRows(rows, [{ id: 'allianceScore', weight: 1 }]),
		).toEqual({ 1: 100, 2: 0, 3: null });
		expect(
			scorePicklistRows(rows, [
				{ id: 'allianceScore', weight: 1, direction: 'lower' },
			]),
		).toEqual({ 1: 0, 2: 100, 3: null });
		expect(
			scorePicklistRows(rows, [{ id: 'scout:totalPoints', weight: 1 }]),
		).toEqual({ 1: 50, 2: null, 3: null });
		expect(scorePicklistRows(rows, [{ id: 'eval()', weight: 1 }])).toEqual({
			1: null,
			2: null,
			3: null,
		});
		expect(
			scorePicklistRows(rows, [
				{ id: 'allianceScore', weight: 1 },
				{ id: 'allianceScore', weight: 2 },
			]),
		).toEqual({ 1: null, 2: null, 3: null });
	});
	it('produces guarded CSV with counts and round-trips team order', () => {
		const csv = picklistMetricCsv(rows, ['scout:totalPoints']);
		expect(csv).toContain('"\'=unsafe"');
		expect(csv).toContain(',10,3,5');
		expect(parsePicklistTeamCsv(csv, [1, 2, 3])).toEqual([1, 2, 3]);
		expect(
			parsePicklistTeamCsv(
				'Team,Name\r\n"2","first, line\nnext"\r\n1,Name\r\n2,Duplicate',
				[1, 2],
			),
		).toEqual([2, 1]);
		expect(() => parsePicklistTeamCsv('4', [1, 2])).toThrow();
		expect(() => parsePicklistTeamCsv('"1', [1, 2])).toThrow();
	});
});
