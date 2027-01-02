import { describe, expect, it } from 'vitest';
import {
	describeObservations,
	metricObservations,
	scoreBreakdown,
} from './metric-detail.ts';
import { scorePicklistRows } from './metrics.ts';
import type { ComparisonRow } from '#lib/features/strategy/comparison/model.ts';
const row = (number: number, total: number, auto: number): ComparisonRow => ({
	team: { number, name: 'Team ' + number, branding: {} },
	cells: {
		'scout:totalPoints': { value: total },
		'scout:autoPoints': { value: auto },
	},
	observations: [
		{
			stationKey: 'Q1_0',
			match: 'Q1',
			number: 1,
			score: 100,
			opponent: 90,
			auto: 20,
			scout: { totalPoints: 0, reportCoverage: 1 },
		},
		{
			stationKey: 'Q2_0',
			match: 'Q2',
			number: 2,
			score: 90,
			opponent: 100,
			auto: 15,
			scout: { totalPoints: 40, reportCoverage: 1 },
		},
		{
			stationKey: 'Q3_0',
			match: 'Q3',
			number: 3,
			score: null,
			opponent: null,
			auto: null,
			scout: {},
		},
	],
});
describe('picklist metric details', () => {
	it('retains zero and distinguishes missing observations', () => {
		const observations = metricObservations(row(1, 20, 10), {
			id: 'scout:totalPoints',
			label: 'Total',
			kind: 'scouting',
			metric: 'totalPoints',
		});
		expect(observations.map((o) => o.value)).toEqual([0, 40, null]);
		expect(describeObservations(observations, 2)).toMatchObject({
			mean: 20,
			median: 20,
			deviation: 20,
			minimum: 0,
			maximum: 40,
			recent: 40,
			known: 2,
			eligible: 3,
		});
		expect(describeObservations(observations, 2).coverage).toBeCloseTo(200 / 3);
	});
	it('shows official score differences only for completed known scores', () => {
		expect(
			metricObservations(row(1, 20, 10), {
				id: 'margin',
				label: 'Margin',
				kind: 'official',
			}).map((o) => o.value),
		).toEqual([10, -10, null]);
	});
	it('weighted contributions add up to the same cohort-normalized pick score', () => {
		const rows = [row(1, 20, 10), row(2, 40, 15), row(3, 30, 20)];
		const criteria = [
			{ id: 'scout:totalPoints', weight: 3 },
			{ id: 'scout:autoPoints', weight: 1, direction: 'lower' as const },
		];
		const details = scoreBreakdown(rows, criteria, 3);
		expect(details.reduce((sum, d) => sum + d.contribution, 0)).toBeCloseTo(
			scorePicklistRows(rows, criteria)[3]!,
		);
		expect(scoreBreakdown(rows, [], 3)).toEqual([]);
	});
});
