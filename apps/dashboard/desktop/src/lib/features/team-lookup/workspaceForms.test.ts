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
import { metricCategories, breakdowns } from '#lib/metrics.ts';
import { demoLookup } from './demo';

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
	it('hides tabs without nonvoided responses for the selected team and event', () => {
		const demo = samplePitForm('2026cagle');
		const empty = {
			...demo,
			id: 'empty-form',
			name: 'Empty form',
			responses: [],
		};
		const draft = { ...demo, committed: false };
		const alliance = { ...demo, target: 'alliance' as const };
		const otherEvent = samplePitForm('2026cacg');
		expect(
			workspaceLookup(
				[demo, empty, draft, alliance, otherEvent],
				team,
				undefined,
				undefined,
				'2026cagle',
			).seasons[0]?.forms.map((form) => form.id),
		).toEqual([demo.id]);
		expect(
			workspaceLookup(
				[demo],
				{ ...team, number: 9999 },
				undefined,
				undefined,
				'2026cagle',
			).seasons[0]?.forms,
		).toEqual([]);
		expect(
			workspaceLookup([demo], team, undefined, undefined, '2026cacg').seasons[0]
				?.forms,
		).toEqual([]);
		const voided = {
			...demo,
			responses: demo.responses.map((r) => ({ ...r, voided: true })),
		};
		expect(
			workspaceLookup([voided], team, undefined, undefined, '2026cagle')
				.seasons[0]?.forms,
		).toEqual([]);
	});
});

describe('legacy lookup catalog', () => {
	it('includes all nine original discrete breakdown metrics and total balls fed', () => {
		expect(breakdowns.map((row) => row.path)).toEqual([
			'robotRole',
			'fieldTraversal',
			'climbResult',
			'beached',
			'scoresWhileMoving',
			'intakeType',
			'disrupts',
			'feederType',
			'autoClimb',
		]);
		expect(
			metricCategories.flatMap((group) =>
				group.metrics.map((metric) => metric.path),
			),
		).toContain('totalBallsFed');
		expect(
			breakdowns
				.find((row) => row.path === 'autoClimb')
				?.segments.map((segment) => segment.path),
		).toEqual(['NOT_ATTEMPTED', 'FAILED', 'SUCCEEDED']);
	});
});

describe('labelled desktop demo seed', () => {
	it('contains a real simulated observation for every legacy metric for each demo roster team', () => {
		const source = demoLookup.sources.find(
			(source) => source.id === 'regional',
		)!;
		for (const team of demoLookup.teams) {
			const reports = demoLookup.reports.filter(
				(report) => report.team === team.number && report.source === source.id,
			);
			for (const metric of metricCategories.flatMap((group) => group.metrics)) {
				expect(
					reports.some(
						(report) => typeof report.metrics?.[metric.path] === 'number',
					),
					metric.path + ' team ' + team.number,
				).toBe(true);
			}
			expect(source.demoOverview?.[team.number]?.rawLovatScore).toBeGreaterThan(
				0,
			);
			expect(source.demoOverview?.[team.number]?.opr).toBeGreaterThan(0);
			expect(source.demoOverview?.[team.number]?.noShows).toBe(0);
		}
	});
});
