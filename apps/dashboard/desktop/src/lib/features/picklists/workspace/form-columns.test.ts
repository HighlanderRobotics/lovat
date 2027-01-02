import { expect, it } from 'vitest';
import type { CustomRatingMetric } from '@lovat/forms';
import type { ComparisonRow } from '#lib/features/strategy/comparison/model.ts';
import {
	formColumnsFor,
	formColumnHeading,
	formColumnId,
	withFormMetricCells,
} from './form-columns.ts';
import { normalizePicklistColumns } from './metrics.ts';
it('builds stable form columns with actual observed statistics and unknowns', async () => {
	const metric: CustomRatingMetric = {
		id: 'test-rating',
		label: 'Pit Scout · Driver rating (v1, 1–10)',
		target: 'match',
		minimum: 1,
		maximum: 10,
		teams: new Map([
			[
				8033,
				{
					mean: 6,
					matches: 2,
					observations: 3,
					samples: [
						{ key: '2026test_qm2', value: 10, observations: 1 },
						{ key: '2026test_qm1', value: 2, observations: 2 },
					],
				},
			],
		]),
	};
	const result = await formColumnsFor([metric]);
	const opts = Object.fromEntries(
		result.groups[0].options.map((x) => [x.label, x.id]),
	);
	const rows = [8033, 5940].map((number) => ({
		team: { number, name: String(number), branding: {} },
		cells: {},
		observations: [],
	})) as ComparisonRow[];
	const enriched = withFormMetricCells(
		rows,
		Object.values(opts),
		result.columns,
		1,
	);
	for (const [name, value] of Object.entries({
		Average: 6,
		'Recent average': 10,
		Median: 6,
		'Standard deviation': 4,
		Maximum: 10,
		Minimum: 2,
		'Observed ratings': 3,
		'Observed matches': 2,
	})) {
		expect(enriched[0].cells[opts[name]].value).toBe(value);
		expect(enriched[1].cells[opts[name]].value).toBeNull();
	}
	expect(formColumnId.test(opts.Median)).toBe(true);
	expect(normalizePicklistColumns([opts.Median])).toEqual([opts.Median]);
	expect(formColumnHeading(opts.Median, result.columns)).toEqual({
		name: 'Pit Scout · Driver rating (v1)',
		statistic: 'Median',
	});
	expect((await formColumnsFor([metric])).groups[0].options).toEqual(
		result.groups[0].options,
	);
});
