import { formResponseInEvent } from '@lovat/forms';
import type { EventSchedule, MatchSummary } from '#lib/data/model.ts';
import type { FormDefinition } from '#lib/features/forms/domain.ts';
import type { Note } from '#lib/api/endpoints.ts';

export const readinessChecklist = [
	'Review previous matches and robot-reliability notes',
	'Confirm pre-match partner huddle',
	'Review starting positions and autonomous routes',
	'Agree on RP objectives and each robot’s role',
	'Agree on contingencies and endgame',
] as const;
export type Briefing = {
	priority: string;
	deadline: string;
	autonomous: string;
	teleop: string;
	endgame: string;
	contingency: string;
	opposition: string;
	roles: Record<string, string>;
	checks: number[];
	confirmed: boolean;
};
export function emptyBriefing(): Briefing {
	return {
		priority: '',
		deadline: '',
		autonomous: '',
		teleop: '',
		endgame: '',
		contingency: '',
		opposition: '',
		roles: {},
		checks: [],
		confirmed: false,
	};
}
export function normalizeBriefing(
	value: unknown,
	participants: readonly number[],
): Briefing {
	if (!value || typeof value !== 'object') return emptyBriefing();
	const raw = value as Partial<Briefing>;
	const text = (value: unknown) =>
		typeof value === 'string' ? value.slice(0, 2000) : '';
	const roles = Object.fromEntries(
		participants.map((team) => [String(team), text(raw.roles?.[team])]),
	);
	const checks = Array.isArray(raw.checks)
		? [
				...new Set(
					raw.checks.filter(
						(n) =>
							Number.isInteger(n) && n >= 0 && n < readinessChecklist.length,
					),
				),
			]
		: [];
	return {
		priority: text(raw.priority),
		deadline: text(raw.deadline),
		autonomous: text(raw.autonomous),
		teleop: text(raw.teleop),
		endgame: text(raw.endgame),
		contingency: text(raw.contingency),
		opposition: text(raw.opposition),
		roles,
		checks,
		confirmed:
			raw.confirmed === true && checks.length === readinessChecklist.length,
	};
}
export function allianceFor(match: MatchSummary, ownTeam: number) {
	if (match.red.includes(ownTeam)) return match.red;
	if (match.blue.includes(ownTeam)) return match.blue;
	return [];
}
export function partnerHistory(
	schedule: EventSchedule | undefined,
	event: string,
	match: MatchSummary,
	team: number,
) {
	if (schedule?.eventId !== event) return null;
	const index = schedule.matches.findIndex((row) => row.key === match.key);
	if (index < 0) return null;
	const matches = schedule.matches
		.slice(0, index)
		.filter(
			(row) =>
				row.phase === 'completed' && [...row.red, ...row.blue].includes(team),
		);
	const scouted = matches.filter((row) =>
		[...row.redStations, ...row.blueStations].some(
			(station) =>
				station.team === team &&
				(station.submitted || station.externalReports > 0),
		),
	);
	return {
		matches: matches.length,
		scouted: scouted.length,
		latest: matches.at(-1)?.label ?? null,
	};
}
/** Only notes from the active event and previous completed matches can support this briefing. */
export function priorNotes(
	notes: readonly Note[],
	schedule: EventSchedule | undefined,
	event: string,
	target: MatchSummary,
	team: number,
): Note[] {
	if (schedule?.eventId !== event) return [];
	const index = schedule.matches.findIndex((row) => row.key === target.key);
	if (index < 0) return [];
	const prior = schedule.matches
		.slice(0, index)
		.filter(
			(row) =>
				row.phase === 'completed' && [...row.red, ...row.blue].includes(team),
		);
	const keys = new Set(prior.map((row) => row.key));
	// The schedule and reports use normalized Lovat keys; an unmatched or ambiguous
	// key is excluded rather than treated as prior evidence.
	return notes.filter(
		(note) =>
			note.matchIdentity.tournamentKey === event &&
			keys.has(note.matchIdentity.toMediumKey()),
	);
}
/** Count only event-attached team-target observations; old pit records remain unscoped. */
export function workspacePitForms(
	forms: readonly FormDefinition[],
	team: number,
	event: string | undefined,
) {
	return forms
		.filter((form) => form.committed && form.target === 'team' && !form.local)
		.map((form) => ({
			id: form.id,
			name: form.name,
			responses: form.responses.filter(
				(response) =>
					response.formId === form.id &&
					response.team === team &&
					response.match == null &&
					response.alliance == null &&
					formResponseInEvent(response, event) &&
					!response.voided,
			).length,
		}));
}
export function briefingLines(
	value: Briefing,
	ownAlliance: readonly number[],
	names: ReadonlyMap<number, string>,
) {
	const lines = [
		value.confirmed ? 'Locally marked ready' : 'Draft — not marked ready',
		'',
		'RP priorities: ' + (value.priority || 'Not set'),
		'Huddle / finalize by: ' + (value.deadline || 'Not set'),
		'Autonomous: ' + (value.autonomous || 'Not set'),
		'Teleop: ' + (value.teleop || 'Not set'),
		'Endgame: ' + (value.endgame || 'Not set'),
		'Contingencies: ' + (value.contingency || 'Not set'),
		'Opposition: ' + (value.opposition || 'Not set'),
		'',
		'Alliance roles',
		...ownAlliance.map(
			(team) =>
				team +
				' ' +
				(names.get(team) ?? '') +
				': ' +
				(value.roles[team] || 'Not set'),
		),
		'',
		'Checklist',
		...readinessChecklist.map(
			(item, index) => (value.checks.includes(index) ? '[x] ' : '[ ] ') + item,
		),
	];
	return lines;
}
