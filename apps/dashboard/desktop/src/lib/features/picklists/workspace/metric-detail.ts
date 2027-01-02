import type { ComparisonRow } from '#lib/features/strategy/comparison/model.ts';
import { ROBOT_COVERAGE } from '#lib/api/comparison-types.ts';
import {
	scorePicklistRows,
	picklistMetricColumns,
	type MetricCriterion,
	type MetricColumn,
} from './metrics.ts';

export type MetricObservation = { match: string; value: number | null };
const known = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value);
export function metricObservations(
	row: ComparisonRow,
	column: MetricColumn,
): MetricObservation[] {
	const supported =
		!!column.metric ||
		[
			'allianceScore',
			'recentScore',
			'scoreChange',
			'scoreSpread',
			'opponentScore',
			'margin',
			'winRate',
			'allianceAuto',
		].includes(column.id);
	if (!supported) return [];
	return row.observations.map((o) => {
		let value: number | null = null;
		if (column.metric) {
			value = o.scout[column.metric] ?? null;
		} else if (column.id === 'opponentScore') value = o.opponent;
		else if (column.id === 'allianceAuto') value = o.auto;
		else if (column.id === 'margin')
			value =
				o.score === null || o.opponent === null ? null : o.score - o.opponent;
		else if (column.id === 'winRate')
			value =
				o.score === null || o.opponent === null
					? null
					: o.score > o.opponent
						? 100
						: o.score === o.opponent
							? 50
							: 0;
		else value = o.score;
		return { match: o.match, value: known(value) ? value : null };
	});
}
export function describeObservations(
	observations: readonly MetricObservation[],
	recent: number,
) {
	const values = observations.map((o) => o.value).filter(known);
	const average = (nums: readonly number[]) =>
		nums.length ? nums.reduce((s, n) => s + n, 0) / nums.length : null;
	const mean = average(values);
	const recentValues = observations
		.slice(-recent)
		.map((o) => o.value)
		.filter(known);
	const sorted = [...values].sort((a, b) => a - b);
	const median = sorted.length
		? (sorted[Math.floor((sorted.length - 1) / 2)] +
				sorted[Math.floor(sorted.length / 2)]) /
			2
		: null;
	return {
		mean,
		median,
		minimum: values.length ? Math.min(...values) : null,
		maximum: values.length ? Math.max(...values) : null,
		deviation:
			mean !== null && values.length >= 2
				? Math.sqrt(average(values.map((v) => (v - mean) ** 2))!)
				: null,
		recent: average(recentValues),
		known: values.length,
		eligible: observations.length,
		coverage: observations.length
			? (values.length / observations.length) * 100
			: null,
	};
}
export function isCoverage(column: MetricColumn) {
	return column.metric === ROBOT_COVERAGE;
}

export function scoreBreakdown(
	rows: readonly ComparisonRow[],
	criteria: readonly MetricCriterion[],
	team: number,
) {
	const active = criteria.filter((c) => c.weight > 0);
	const complete = rows.filter((row) =>
		active.every((c) => known(row.cells[c.id]?.value)),
	);
	const selected = complete.find((row) => row.team.number === team);
	const total = active.reduce((sum, c) => sum + c.weight, 0);
	if (!selected || !total || scorePicklistRows(rows, criteria)[team] == null)
		return [];
	return active.map((criterion) => ({
		label:
			picklistMetricColumns.find((c) => c.id === criterion.id)?.label ??
			criterion.id,
		weight: criterion.weight,
		direction: criterion.direction ?? 'higher',
		value: selected.cells[criterion.id].value!,
		contribution:
			(scorePicklistRows(complete, [criterion])[team]! * criterion.weight) /
			total,
	}));
}
