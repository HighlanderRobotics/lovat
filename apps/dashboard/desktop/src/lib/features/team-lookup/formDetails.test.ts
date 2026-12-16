import { describe, expect, it } from 'vitest';
import { formBreakdownDetail, formMetricDetail } from './formDetails.ts';
import type { Form, Report } from './model.ts';

const form: Form = { id: 'pit', label: 'Pit Scouting', questions: [] };
const report: Report = {
	id: 'response-1',
	team: 8033,
	season: 'workspace',
	source: 'workspace',
	scouter: 'Sample scout',
};

describe('shared Team Lookup details for form responses', () => {
	it('uses real response IDs, a rating scale, and numeric values only', () => {
		expect(
			formMetricDetail(
				form,
				{ id: 'score', kind: 'rating', label: 'Score', max: 10 },
				[
					{ report, answer: 0 },
					{ report: { ...report, id: 'invalid' }, answer: '10' },
				],
			),
		).toEqual({
			name: 'Pit Scouting',
			maximum: 10,
			points: [{ id: 'response-1', label: 'R1', value: 0 }],
		});
	});

	it('keeps all known multi-select segments on one report row', () => {
		const options = [
			{ id: 'drive', label: 'Drive' },
			{ id: 'intake', label: 'Intake' },
		];
		expect(
			formBreakdownDetail(
				form,
				{ id: 'parts', kind: 'multiple', label: 'Parts', options },
				[{ report, answer: ['intake', 'old-id', 'drive', 'drive'] }],
			),
		).toEqual({
			name: 'Pit Scouting',
			options,
			reports: [
				{
					id: 'response-1',
					label: 'Form response · Sample scout',
					segments: ['intake', 'drive'],
				},
			],
		});
	});

	it('keeps a false boolean as a No response', () => {
		const output = formBreakdownDetail(
			form,
			{ id: 'broken', kind: 'boolean', label: 'Broken?' },
			[{ report, answer: false }],
		);
		expect(output.options).toEqual([
			{ id: 'yes', label: 'Yes' },
			{ id: 'no', label: 'No' },
		]);
		expect(output.reports[0]?.segments).toEqual(['no']);
	});
});
