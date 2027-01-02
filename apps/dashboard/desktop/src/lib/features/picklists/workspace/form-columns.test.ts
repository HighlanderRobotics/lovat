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
		formId: 'pit',
		formName: 'Pit Scout',
		questionId: 'driver',
		questionTitle: 'Driver rating',
		version: 1,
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
		result.forms[0].questions[0].options.map((x) => [x.label, x.id]),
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
		name: 'Pit Scout',
		question: 'Driver rating',
		statistic: 'Median',
	});
	expect(
		(await formColumnsFor([metric])).forms[0].questions[0].options,
	).toEqual(result.forms[0].questions[0].options);
});

it('groups questions by stable form identity, not punctuation in display names', async () => {
	const base: CustomRatingMetric = {
		id: 'rating-a',
		label: 'not used for grouping',
		formId: 'form1',
		formName: 'Pit · Main',
		questionId: 'q1',
		questionTitle: 'Reliability · electrical',
		version: 1,
		target: 'team',
		minimum: 1,
		maximum: 5,
		teams: new Map(),
	};
	const result = await formColumnsFor([
		base,
		{ ...base, id: 'rating-b', questionId: 'q2', questionTitle: 'Intake' },
		{ ...base, id: 'rating-c', formId: 'form2', formName: 'Pit · Main' },
	]);
	expect(result.forms.map((form) => [form.id, form.questions.length])).toEqual([
		['form1', 2],
		['form2', 1],
	]);
	expect(result.forms[0].questions[0].label).toBe('Reliability · electrical');
	expect(
		formColumnHeading(
			result.forms[0].questions[0].options[0].id,
			result.columns,
		),
	).toEqual({
		name: 'Pit · Main',
		question: 'Reliability · electrical',
		statistic: 'Avg',
	});
});

it('keeps revisions distinct in the picker without adding revision labels to headers', async () => {
	const base: CustomRatingMetric = {
		id: 'first',
		label: '',
		formId: 'pit',
		formName: 'Pit',
		questionId: 'q',
		questionTitle: 'Intake',
		version: 1,
		target: 'team',
		minimum: 1,
		maximum: 5,
		teams: new Map(),
	};
	const result = await formColumnsFor([
		base,
		{ ...base, id: 'second', version: 2 },
	]);
	const [first, second] = result.forms[0].questions;
	expect(first.label).toBe('Intake (revision 1, 1–5)');
	expect(second.label).toBe('Intake (revision 2, 1–5)');
	expect(first.options[0].id).not.toBe(second.options[0].id);
	expect(formColumnHeading(first.options[0].id, result.columns)?.question).toBe(
		'Intake',
	);
	expect(
		formColumnHeading(second.options[0].id, result.columns)?.question,
	).toBe('Intake');
});
