import { formResponseInEvent } from '@lovat/forms';
import { lovatAPI, raise } from '#lib/api/client.ts';
import { demoPitFormId } from '#lib/auth/pitPreviewReturn.ts';
import {
	copy,
	sampleQuestions,
	type FormDefinition,
	type FormQuestion,
} from '#lib/features/forms/domain.ts';
import type { TeamStanding, TeamSummary } from '#lib/data/model.ts';
import type { Answer, LookupData, Question, Report } from './model.ts';
import { answerPhotos } from './answerPhotos.ts';

export { demoPitFormId };
const stagingWeb = 'https://lovat-dashboard-staging.up.railway.app';
const stagingApi = 'https://lovat-server-staging.up.railway.app';

export function stagingPitPreview(workspace?: number | null) {
	if (workspace !== 8033 || typeof location === 'undefined') return false;
	// The Vite dev token is compiled out of every distributed build.
	if (import.meta.env.DEV && __DEV_TOKEN__) return true;
	return (
		import.meta.env.LOVAT_SANDBOX_APP_V2 === '1' &&
		location.origin === stagingWeb &&
		lovatAPI.baseUrl.replace(/\/$/, '') === stagingApi
	);
}

// These observations are invented. Team numbers match the staging roster only
// so the same form can be opened from different Team Lookup pages.
type PitPart = 'shooter' | 'drive' | 'intake' | 'hopper' | 'other';
type PitDemoRow = [
	team: number,
	rating: number,
	broken: boolean,
	parts: PitPart[],
	notes: string,
	photo?: string[],
];
// Keep the supplied Figma example on the first slide and reuse the bundled
// Highlander renders for two distinct views without fetching any photos.
const figmaDemoPhoto = '/design-assets/baed9.png';
const demoPitRows: PitDemoRow[] = [
	[
		8033,
		5,
		true,
		['drive', 'shooter'],
		'Checked that the battery strap held while moving the robot.',
		[
			figmaDemoPhoto,
			'/robot-photos/2026-8033-WNmeh6U.jpg',
			'/robot-photos/2026-8033-Xz9H7X0.jpg',
		],
	],
	[8033, 7, true, ['drive', 'intake'], 'Inspected the intake between runs.'],
	[8033, 6, false, [], 'The wiring labels were easy to read.'],
	[8033, 4, true, ['hopper'], 'The pit crew logged a quick hopper check.'],
	[
		8033,
		10,
		false,
		[],
		'Harness and battery connector stayed secure throughout the demo inspection.',
	],
	[
		8033,
		8,
		true,
		['shooter', 'intake', 'hopper'],
		'The demo crew marked three parts, then retested each independently before recording a follow-up.',
	],
	[
		8033,
		3,
		true,
		['other'],
		'Logged an intermittent connector; the demo crew reseated it and repeated the inspection.',
	],
	[8033, 9, false, [], ''],
	[
		114,
		5,
		true,
		['drive', 'shooter'],
		'Checked the drivetrain and shooter after a demo practice run. The photo is the 8033 design placeholder, not this team.',
		[figmaDemoPhoto],
	],
	[
		253,
		6,
		true,
		['shooter', 'hopper'],
		'Ran a short feed check while documenting the shooter repair.',
	],
	[
		253,
		9,
		false,
		[],
		'Battery and connectors held through the second inspection.',
	],
	[
		841,
		1,
		true,
		['other'],
		'The example checklist flagged a loose power connector.',
	],
	[841, 7, false, [], 'Repeat inspection passed with a replacement battery.'],
	[1323, 10, false, [], 'All demo electrical checks passed.'],
	[
		1323,
		7,
		true,
		['intake'],
		'The example scout checked the intake after a belt replacement.',
	],
	[
		4904,
		5,
		true,
		['drive', 'hopper'],
		'The demo crew inspected the hopper and tightened a drivetrain bracket.',
	],
	[4904, 6, false, [], ''],
	[
		5104,
		7,
		true,
		['shooter', 'other'],
		'Followed up on a sensor and shooter check between sample runs.',
	],
	[5104, 8, false, [], 'No issue was marked on the example follow-up.'],
	[5940, 9, false, [], 'The mock wiring check was complete.'],
	[
		5940,
		6,
		true,
		['intake', 'hopper'],
		'The demo inspection marked both parts for another look.',
	],
];

/** Read-only fixtures: never write a demo resource or mix it with event analytics. */
export function samplePitForm(event?: string): FormDefinition {
	const questions = sampleQuestions();
	questions[3].options = [
		['shooter', 'Shooter'],
		['drive', 'Drivetrain'],
		['intake', 'Intake'],
		['hopper', 'Hopper'],
		['other', 'Other'],
	].map(([id, label]) => ({ id: id!, label: label!, hint: '' }));
	return {
		id: demoPitFormId,
		name: 'Demo Pit Scouting',
		description: 'Synthetic staging responses, not actual observations.',
		owner: 'Staging demo',
		target: 'team',
		questions,
		version: 1,
		acceptResponses: false,
		committed: true,
		assignments: {},
		shifts: [],
		responses: demoPitRows.map(
			([team, electrical, broken, parts, notes, photo], index) => ({
				id: demoPitFormId + ':' + (index + 1),
				formId: demoPitFormId,
				version: 1,
				tournamentKey: event,
				team,
				match: null,
				alliance: null,
				scouter: 'Example scout ' + (index + 1),
				receivedAt: new Date(
					Date.UTC(2026, 2, 21, 19, index * 10),
				).toISOString(),
				questions: copy(questions),
				answers: {
					electrical,
					photo: photo ? [...photo] : [],
					broken: broken ? 'yes' : 'no',
					parts: [...parts],
					notes: notes ? 'Synthetic example: ' + notes : '',
				},
			}),
		),
	};
}

export async function readWorkspaceForms(): Promise<FormDefinition[]> {
	const forms: FormDefinition[] = [];
	let skip: number | null = 0;
	while (skip !== null) {
		const response = await lovatAPI.resource(
			'GET',
			'/v1/manager/workspace/forms?skip=' + skip,
		);
		if (!response.ok) raise(response, 'Could not load shared forms.');
		const page = response.json<{
			items: { deleted: boolean; value: FormDefinition }[];
			nextSkip: number | null;
		}>();
		for (const row of page.items)
			if (!row.deleted && row.value.committed) forms.push(row.value);
		if (
			page.nextSkip !== null &&
			(!Number.isSafeInteger(page.nextSkip) || page.nextSkip <= skip)
		)
			throw new Error('Invalid forms page.');
		skip = page.nextSkip;
	}
	return forms;
}

const kinds: Record<FormQuestion['kind'], Question['kind']> = {
	Rating: 'rating',
	Photo: 'photo',
	'Single select': 'single',
	'Multiple Select': 'multiple',
	'Short Answer Text': 'text',
	'': 'text',
};
function lookupQuestion(q: FormQuestion): Question {
	const boolean =
		q.kind === 'Single select' &&
		q.options.length === 2 &&
		q.options.some((x) => x.label.toLowerCase() === 'yes') &&
		q.options.some((x) => x.label.toLowerCase() === 'no');
	return {
		id: q.id,
		label: q.title,
		kind: boolean ? 'boolean' : kinds[q.kind],
		options: boolean ? undefined : q.options.length ? q.options : undefined,
		max: q.kind === 'Rating' ? q.maximum : undefined,
	};
}
function answerFor(q: FormQuestion, answer: Answer | null): Answer | null {
	if (q.kind === 'Photo') {
		const photos = answerPhotos(answer);
		return photos.length ? photos : null;
	}
	if (lookupQuestion(q).kind === 'boolean' && typeof answer === 'string') {
		const option = q.options.find(({ id }) => id === answer);
		return option ? option.label.toLowerCase() === 'yes' : null;
	}
	return answer;
}

export function workspaceLookup(
	forms: readonly FormDefinition[],
	team: TeamSummary,
	standing?: TeamStanding,
	record?: string | null,
	event?: string,
	includeEmpty = false,
): LookupData {
	const reports: Report[] = [];
	const available = forms.flatMap((form) => {
		const responses = form.responses.filter(
			(response) =>
				response.team === team.number &&
				response.formId === form.id &&
				(event === undefined || formResponseInEvent(response, event)) &&
				(form.target === 'team' ? response.match === null : !!response.match) &&
				response.alliance === null &&
				!response.voided,
		);
		if (
			(!responses.length && !includeEmpty) ||
			!form.committed ||
			form.target === 'alliance'
		)
			return [];
		const questions = new Map(
			form.questions.map((question) => [question.id, question]),
		);
		for (const response of responses) {
			for (const question of response.questions)
				if (!questions.has(question.id)) questions.set(question.id, question);
			reports.push({
				id: form.id + ':' + response.id,
				team: team.number,
				season: 'workspace',
				source: 'workspace',
				match: response.match ?? 'Pit scouting response',
				scouter: response.scouter,
				forms: {
					[form.id]: Object.fromEntries(
						response.questions.map((q) => [
							q.id,
							answerFor(q, response.answers[q.id] ?? null),
						]),
					),
				},
				capturedFormQuestions: {
					[form.id]: response.questions.map(lookupQuestion),
				},
			});
		}
		return [
			{
				id: form.id,
				label: form.name,
				questions: [...questions.values()].map(lookupQuestion),
			},
		];
	});
	return {
		teams: [{ number: team.number, name: team.name, logo: team.branding.logo }],
		seasons: [
			{
				id: 'workspace',
				label: 'Workspace forms',
				categories: [],
				breakdowns: [],
				forms: available,
			},
		],
		sources: [
			{
				id: 'workspace',
				label: 'Workspace forms',
				season: 'workspace',
				reportSources: ['workspace'],
				build: 'workspace',
				teamStandings:
					standing?.rank == null
						? undefined
						: {
								[team.number]: {
									rank: standing.rank,
									record: standing.record ?? record ?? '—',
								},
							},
			},
		],
		reports,
		photos: [],
	};
}
