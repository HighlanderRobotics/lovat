import type { AssignmentChange, TeamAssignment } from '#lib/data/model.ts';
import {
	DataSourceError,
	type DashboardDataSource,
} from '#lib/data/source.ts';
import { createFixtures, type MockFixtures } from '#lib/data/mock/fixtures.ts';
import { scheduledMatch } from '#lib/data/mock/scouting.ts';

/** `success` serves the seeded event; `empty` an event with no data yet; `failure` rejects every call. */
export type MockScenario = 'success' | 'empty' | 'failure';
export const mockScenarios: readonly MockScenario[] = [
	'success',
	'empty',
	'failure',
];

export interface MockOptions {
	scenario?: MockScenario;
	/** Delay before every response, to exercise loading states. */
	latencyMs?: number;
}

export interface MockDataSource extends DashboardDataSource {
	readonly kind: 'mock';
	readonly scenario: MockScenario;
	/** Restores the seeded fixtures, discarding every mock mutation. */
	reset(): void;
}

function emptyFixtures(): MockFixtures {
	const seeded = createFixtures();
	return {
		...seeded,
		standings: [],
		forms: [],
		assignments: {},
		schedule: [],
		breaks: [],
	};
}

export function createMockDataSource(
	options: MockOptions = {},
): MockDataSource {
	const scenario = options.scenario ?? 'success';
	const latency = Math.max(0, options.latencyMs ?? 0);
	const seed = () =>
		scenario === 'empty' ? emptyFixtures() : createFixtures();
	let state = seed();

	/** Every response is a copy, so callers can never mutate mock state directly. */
	async function respond<T>(read: () => T): Promise<T> {
		if (latency) await new Promise((resolve) => setTimeout(resolve, latency));
		if (scenario === 'failure')
			throw new DataSourceError(
				'Mock data source is in the failure scenario.',
				'unavailable',
			);
		return structuredClone(read());
	}

	function form(formId: string) {
		const found = state.forms.find((item) => item.id === formId);
		if (!found) throw new DataSourceError(`No form ${formId}.`, 'not-found');
		return found;
	}

	return {
		kind: 'mock',
		scenario,
		reset() {
			state = seed();
		},
		currentUser: () => respond(() => state.user),
		currentEvent: () => respond(() => state.event),
		listTournaments: (query = '') =>
			respond(() => {
				const term = query.trim().toLowerCase();
				return state.tournaments.filter(
					(t) =>
						!term ||
						t.name.toLowerCase().includes(term) ||
						t.key.includes(term),
				);
			}),
		selectTournament: (tournament) =>
			respond(() => {
				if (tournament)
					state.event = {
						id: tournament.key,
						name: tournament.name,
						team: state.event.team,
					};
			}),
		dataSources: () => respond(() => state.sources),
		listApiKeys: () => respond(() => state.apiKeys),
		listStandings: (eventId) =>
			respond(() =>
				state.standings.filter((standing) => standing.eventId === eventId),
			),
		matchStatus: (eventId) =>
			respond(() => {
				const schedule =
					eventId === state.event.id ? state.schedule : [];
				const team = state.event.team;
				return {
					eventId,
					team,
					now: schedule.find((m) => m.number === state.nowMatch) ?? null,
					next:
						schedule.find(
							(m) =>
								m.number > state.nowMatch &&
								[...m.red, ...m.blue].includes(team),
						) ?? null,
				};
			}),
		listSchedule: (eventId) =>
			respond(() => {
				const own = eventId === state.event.id;
				return {
					eventId,
					matches: own
						? state.schedule.map((match) =>
								scheduledMatch(match, state.nowMatch, state.scouters),
							)
						: [],
					breaks: own ? state.breaks : [],
				};
			}),
		listForms: () => respond(() => state.forms),
		listScouters: () => respond(() => state.scouters),
		listTeamAssignments: (formId) =>
			respond(() => {
				form(formId);
				return state.assignments[formId] ?? [];
			}),
		saveTeamAssignments: (formId, changes: readonly AssignmentChange[]) =>
			respond(() => {
				if (form(formId).target !== 'team')
					throw new DataSourceError(
						'Only team forms have team assignments.',
						'invalid',
					);
				const current = state.assignments[formId] ?? [];
				const scouters = new Set(state.scouters.map((s) => s.name));
				const next: TeamAssignment[] = current.map((item) => ({ ...item }));
				for (const change of changes) {
					const target = next.find((item) => item.team.number === change.team);
					if (!target)
						throw new DataSourceError(
							`Team ${change.team} is not a target of this form.`,
							'invalid',
						);
					if (change.assignee !== null && !scouters.has(change.assignee))
						throw new DataSourceError(
							`${change.assignee} is not a scouter on this team.`,
							'invalid',
						);
					target.assignee = change.assignee;
				}
				// Validation passed for every change, so the whole batch is applied at once.
				state.assignments[formId] = next;
				return next;
			}),
	};
}
