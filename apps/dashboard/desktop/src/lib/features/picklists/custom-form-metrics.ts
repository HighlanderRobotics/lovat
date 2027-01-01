import type { DashboardDataSource } from '#lib/data/source.ts';
import type { EventSchedule } from '#lib/data/model.ts';
import type { FormDefinition } from '#lib/features/forms/domain.ts';
import { lovatAPI, raise } from '#lib/api/client.ts';

export interface RatingSummary {
	/** Mean of per-match means; several scouts in one match do not overpower other matches. */
	mean: number;
	observations: number;
	matches: number;
}
export interface CustomRatingMetric {
	id: string;
	label: string;
	minimum: number;
	maximum: number;
	teams: Map<number, RatingSummary>;
}
type MetricSamples = Omit<CustomRatingMetric, 'teams'> & {
	teams: Map<number, Map<string, { sum: number; count: number }>>;
};

// Team-scope form responses lack a persisted event ID. Alliance forms have no
// individual robot target. Only canonical, confirmed team-in-match observations
// can be attributed to a robot at this event.
export function deriveCustomRatings(
	eventId: string,
	schedule: EventSchedule,
	forms: readonly FormDefinition[],
) {
	if (schedule.eventId !== eventId)
		throw new Error('Schedule event does not match this workspace.');
	const slots = new Map<string, Set<number>>();
	for (const match of schedule.matches) {
		const suffix = match.key.slice(eventId.length + 1);
		if (match.key.startsWith(eventId + '_') && /^(qm|em)[1-9]\d*$/.test(suffix))
			slots.set(match.key, new Set([...match.red, ...match.blue]));
	}
	const metrics = new Map<string, MetricSamples>();
	for (const form of forms) {
		if (form.target !== 'match' || form.local || !Array.isArray(form.responses))
			continue;
		const seen = new Set<string>();
		for (const response of form.responses) {
			if (
				response.formId !== form.id ||
				response.voided ||
				!response.match ||
				response.alliance !== null ||
				!response.team ||
				!slots.get(response.match)?.has(response.team) ||
				!Number.isInteger(response.version) ||
				response.version < 1 ||
				response.version > form.version ||
				seen.has(response.id) ||
				!response.answers ||
				!Array.isArray(response.questions)
			)
				continue;
			seen.add(response.id);
			for (const question of response.questions) {
				const { id, title, kind, minimum, maximum } = question;
				if (
					kind !== 'Rating' ||
					!Number.isFinite(minimum) ||
					!Number.isFinite(maximum) ||
					minimum >= maximum
				)
					continue;
				const answer = response.answers[id];
				if (
					typeof answer !== 'number' ||
					!Number.isInteger(answer) ||
					answer < minimum ||
					answer > maximum
				)
					continue;
				// Do not combine different question versions, scales, or titles.
				const key = JSON.stringify([
					form.id,
					response.version,
					id,
					title,
					minimum,
					maximum,
				]);
				let metric = metrics.get(key);
				if (!metric) {
					metric = {
						id: key,
						label: `${form.name} · ${title} (v${response.version}, ${minimum}–${maximum})`,
						minimum,
						maximum,
						teams: new Map(),
					};
					metrics.set(key, metric);
				}
				let matchSamples = metric.teams.get(response.team);
				if (!matchSamples) {
					matchSamples = new Map();
					metric.teams.set(response.team, matchSamples);
				}
				const sample = matchSamples.get(response.match) ?? { sum: 0, count: 0 };
				sample.sum += answer;
				sample.count++;
				matchSamples.set(response.match, sample);
			}
		}
	}
	return [...metrics.values()]
		.map(({ teams, ...metric }): CustomRatingMetric => ({
			...metric,
			teams: new Map(
				[...teams].map(([team, matchSamples]) => {
					const values = [...matchSamples.values()];
					return [
						team,
						{
							mean:
								values.reduce(
									(sum, value) => sum + value.sum / value.count,
									0,
								) / values.length,
							observations: values.reduce((sum, value) => sum + value.count, 0),
							matches: values.length,
						},
					];
				}),
			),
		}))
		.sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}

interface FormPage {
	items: { id: string; value: FormDefinition; deleted: boolean }[];
	nextSkip: number | null;
}

/** Use a fresh, session-authorized server response, not local pending workspace drafts. */
export async function loadCustomRatings(
	data: DashboardDataSource,
	eventId: string,
	isCurrent: () => boolean,
) {
	if (data.kind !== 'api')
		throw new Error('Custom form ratings require a connected workspace.');
	const check = () => {
		if (!isCurrent()) throw new Error('Workspace changed.');
	};
	check();
	const schedule = await data.listSchedule(eventId);
	check();
	const forms = new Map<string, FormDefinition>();
	let skip: number | null = 0;
	while (skip !== null) {
		const response = await lovatAPI.resource(
			'GET',
			`/v1/manager/workspace/forms?skip=${skip}`,
		);
		check();
		if (!response.ok)
			raise(response, 'Could not load authorized form responses.');
		const page = response.json<FormPage>();
		if (!Array.isArray(page.items)) throw new Error('Invalid form response.');
		for (const row of page.items)
			if (!row.deleted && row.value?.id === row.id)
				forms.set(row.id, row.value);
		if (
			page.nextSkip !== null &&
			(!Number.isInteger(page.nextSkip) ||
				page.nextSkip <= skip ||
				page.nextSkip > 100000)
		)
			throw new Error('Invalid form pagination.');
		skip = page.nextSkip;
	}
	check();
	return deriveCustomRatings(eventId, schedule, [...forms.values()]);
}
