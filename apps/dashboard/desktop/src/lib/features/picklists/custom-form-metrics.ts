import type { DashboardDataSource } from '#lib/data/source.ts';
import type { EventSchedule } from '#lib/data/model.ts';
import type { FormDefinition } from '#lib/features/forms/domain.ts';
import { lovatAPI, raise } from '#lib/api/client.ts';

import { formRatingMetrics, type CustomRatingMetric } from '@lovat/forms';
export type { CustomRatingMetric } from '@lovat/forms';

export function deriveCustomRatings(
	eventId: string,
	schedule: EventSchedule,
	forms: readonly FormDefinition[],
	roster: readonly number[] = [],
	includeSamples = false,
): CustomRatingMetric[] {
	if (schedule.eventId !== eventId)
		throw new Error('Schedule event does not match this workspace.');
	const slots = new Map<string, Set<number>>();
	const teams = new Set(roster);
	for (const match of schedule.matches) {
		const suffix = match.key.slice(eventId.length + 1);
		if (
			match.key.startsWith(eventId + '_') &&
			/^(qm|em)[1-9]\d*$/.test(suffix)
		) {
			const scheduled = new Set([...match.red, ...match.blue]);
			slots.set(match.key, scheduled);
			for (const team of scheduled) teams.add(team);
		}
	}
	return formRatingMetrics(
		{ event: eventId, matches: slots, teams },
		forms,
		includeSamples,
	);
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
	includeSamples = false,
) {
	if (data.kind !== 'api')
		throw new Error('Custom form ratings require a connected workspace.');
	const check = () => {
		if (!isCurrent()) throw new Error('Workspace changed.');
	};
	check();
	const [schedule, roster] = await Promise.all([
		data.listSchedule(eventId),
		data.listTeams(eventId),
	]);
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
	return deriveCustomRatings(
		eventId,
		schedule,
		[...forms.values()],
		roster.map((team) => team.number),
		includeSamples,
	);
}

export function selectedCustomWeights(
	weights: Readonly<Record<string, number>>,
	includeZero = false,
) {
	return Object.entries(weights).flatMap(([key, weight]) =>
		key.startsWith('custom:') && (weight > 0 || (includeZero && weight === 0))
			? [{ id: key.slice(7), weight }]
			: [],
	);
}
export function customWeightLabel(
	id: string,
	ratings: readonly CustomRatingMetric[],
) {
	const known = ratings.find((metric) => metric.id === id);
	if (known) return known.label;
	try {
		const [form, version, question, minimum, maximum, target] = JSON.parse(id);
		return `${target === 'team' ? 'Pit' : 'Match'} rating · ${question} (v${version}, ${minimum}–${maximum})`;
	} catch {
		return 'Unavailable custom rating';
	}
}
