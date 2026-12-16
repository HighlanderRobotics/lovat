import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	demoPitFormId,
	samplePitForm,
	stagingPitPreview,
	workspaceLookup,
} from './workspaceForms.ts';
import { validateDefinition } from '#lib/features/forms/domain.ts';
import { distribution } from './model.ts';

const team = { number: 8033, name: 'Example', branding: {} };
describe('workspace form responses in Team Lookup', () => {
	it('keeps the original demo ID and projects all five question types', () => {
		const demo = samplePitForm();
		expect(demo.id).toBe('staging-demo-pit-scouting');
		expect(demo.acceptResponses).toBe(false);
		expect(validateDefinition(demo, demo.questions)).toBeNull();
		const result = workspaceLookup([demo], team);
		expect(result.seasons[0]?.forms[0]?.questions.map((q) => q.kind)).toEqual([
			'rating',
			'photo',
			'boolean',
			'multiple',
			'text',
		]);
		expect(result.reports).toHaveLength(8);
		expect(Object.keys(result.reports[0]!.forms![demoPitFormId]!)).toHaveLength(
			5,
		);
		expect(result.reports[0]?.forms?.[demoPitFormId]?.broken).toBe(true);
		expect(result.reports[2]?.forms?.[demoPitFormId]?.broken).toBe(false);
		const photos = result.reports[0]?.forms?.[demoPitFormId]?.photo;
		expect(photos).toBeInstanceOf(Array);
		expect(photos).toHaveLength(3);
		expect(new Set(photos as string[]).size).toBe(3);
		expect((photos as string[])[0]).toBe('/design-assets/baed9.png');
		for (const photo of photos as string[])
			expect(
				existsSync(new URL('../../../../static' + photo, import.meta.url)),
			).toBe(true);
		expect(result.reports[2]?.forms?.[demoPitFormId]?.photo).toBeNull();
	});

	it('exercises ratings, multi-select distributions and roster team isolation', () => {
		const demo = samplePitForm();
		expect(demo.responses).toHaveLength(21);
		expect(new Set(demo.responses.map(({ team }) => team)).size).toBe(8);
		expect(new Set(demo.responses.map(({ id }) => id)).size).toBe(21);
		const result = workspaceLookup([demo], team);
		const questions = result.seasons[0]!.forms[0]!.questions;
		const answers = result.reports.map(
			(report) => report.forms![demoPitFormId]!,
		);
		expect(answers.map((answer) => answer.electrical)).toEqual([
			5, 7, 6, 4, 10, 8, 3, 9,
		]);
		expect(
			distribution(
				questions[3]!.options!,
				answers.map((answer) => answer.parts ?? []),
			).map(({ percent }) => percent),
		).toEqual([25, 25, 25, 25, 12.5]);
		const otherTeam = { ...team, number: 841 };
		const other = workspaceLookup([demo], otherTeam);
		expect(
			other.reports.map((report) => report.forms?.[demoPitFormId]?.electrical),
		).toEqual([1, 7]);
		expect(other.reports.every((report) => report.team === 841)).toBe(true);
		const single = workspaceLookup([demo], { ...team, number: 114 });
		expect(single.reports).toHaveLength(1);
		expect(single.reports[0]?.forms?.[demoPitFormId]).toEqual({
			electrical: 5,
			photo: ['/design-assets/baed9.png'],
			broken: true,
			parts: ['drive', 'shooter'],
			notes: expect.stringContaining('8033 design placeholder'),
		});
		expect(stagingPitPreview(841)).toBe(false);
		expect(workspaceLookup([demo], { ...team, number: 9999 }).reports).toEqual(
			[],
		);
	});

	it('filters other teams, voided responses, drafts and untrusted photo URLs', () => {
		const demo = samplePitForm();
		demo.responses[0]!.voided = true;
		demo.responses[1]!.team = 114;
		demo.responses[2]!.answers.photo = [
			'https://example.invalid/picture.png',
			'/design-assets/../picture.png',
		];
		const result = workspaceLookup([demo], team);
		expect(result.reports).toHaveLength(6);
		expect(result.reports[0]?.forms?.[demoPitFormId]?.photo).toBeNull();
		expect(
			workspaceLookup([{ ...demo, committed: false }], team).reports,
		).toEqual([]);
	});
});
