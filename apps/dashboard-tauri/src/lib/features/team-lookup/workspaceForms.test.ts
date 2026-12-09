import { describe, expect, it } from 'vitest';
import {
	demoPitFormId,
	samplePitForm,
	workspaceLookup,
} from './workspaceForms.ts';
import { validateDefinition } from '#lib/features/forms/domain.ts';

const team = { number: 8033, name: 'Example', branding: {} };
describe('workspace form responses in Team Lookup', () => {
	it('projects all five question types with four completed example responses', () => {
		const demo = samplePitForm();
		expect(validateDefinition(demo, demo.questions)).toBeNull();
		const result = workspaceLookup([demo], team);
		expect(result.seasons[0]?.forms[0]?.questions.map((q) => q.kind)).toEqual([
			'rating',
			'photo',
			'boolean',
			'multiple',
			'text',
		]);
		expect(result.reports).toHaveLength(4);
		expect(Object.keys(result.reports[0]!.forms![demoPitFormId]!)).toHaveLength(
			5,
		);
		expect(result.reports[0]?.forms?.[demoPitFormId]?.broken).toBe(true);
		expect(result.reports[0]?.forms?.[demoPitFormId]?.photo).toEqual([
			'/design-assets/baed9.png',
		]);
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
		expect(result.reports).toHaveLength(2);
		expect(result.reports[0]?.forms?.[demoPitFormId]?.photo).toBeNull();
		expect(
			workspaceLookup([{ ...demo, committed: false }], team).reports,
		).toEqual([]);
	});
});
