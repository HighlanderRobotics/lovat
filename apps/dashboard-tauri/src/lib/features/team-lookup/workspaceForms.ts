import { lovatAPI, raise } from '#lib/api/client.ts';
import {
	copy,
	sampleQuestions,
	type FormDefinition,
	type FormQuestion,
} from '#lib/features/forms/domain.ts';
import type { TeamStanding, TeamSummary } from '#lib/data/model.ts';
import type { Answer, LookupData, Question, Report } from './model.ts';

export const demoPitFormId = 'staging-demo-pit-scouting';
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

/** Read-only fixtures: never write a demo resource or mix it with event analytics. */
export function samplePitForm(): FormDefinition {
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
		description: 'Synthetic staging responses. The photo is the Figma example.',
		owner: 'Staging demo',
		target: 'team',
		questions,
		version: 1,
		acceptResponses: false,
		committed: true,
		assignments: {},
		shifts: [],
		responses: [5, 7, 6, 4].map((rating, index) => ({
			id: demoPitFormId + ':' + (index + 1),
			formId: demoPitFormId,
			version: 1,
			team: 8033,
			match: null,
			alliance: null,
			scouter: 'Example scout ' + (index + 1),
			receivedAt: new Date(Date.UTC(2026, 2, 21, 19, index * 10)).toISOString(),
			questions: copy(questions),
			answers: {
				electrical: rating,
				photo: ['/design-assets/baed9.png'],
				broken: index < 2 ? 'yes' : 'no',
				parts: [
					['drive', 'shooter'],
					['drive', 'intake'],
					['drive'],
					['hopper'],
				][index]!,
				notes: [
					'Synthetic example: checked that the battery strap held while moving the robot.',
					'Synthetic example: the intake was inspected between runs.',
					'Synthetic example: the wiring labels were easy to read.',
					'Synthetic example: the pit crew logged a quick drivetrain check.',
				][index]!,
			},
		})),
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
		// Workspace payloads may contain arbitrary strings. Only use known first-party assets.
		const photos = (
			typeof answer === 'string'
				? [answer]
				: Array.isArray(answer)
					? answer
					: []
		).filter((src) =>
			/^\/(?:design-assets|robot-photos)\/[a-z\d_-]+\.(?:avif|gif|jpe?g|png|webp)$/i.test(
				src,
			),
		);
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
): LookupData {
	const reports: Report[] = [];
	const available = forms.flatMap((form) => {
		const responses = form.responses.filter(
			(response) =>
				response.team === team.number &&
				response.formId === form.id &&
				!response.voided,
		);
		if (!responses.length || !form.committed || form.target === 'alliance')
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
