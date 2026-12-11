import type { AssignmentChange, TeamAssignment } from '#lib/data/model.ts';
import { DataSourceError, type DashboardDataSource } from '#lib/data/source.ts';
import { rankingRows } from '#lib/features/rankings/model.ts';
import { createFixtures, type MockFixtures } from '#lib/data/mock/fixtures.ts';
import { scheduledMatch } from '#lib/data/mock/scouting.ts';

/** `success` serves the seeded event; `empty` an event with no data yet; `failure` rejects every call. */
export type MockScenario =
	| 'completed'
	| 'success'
	| 'empty'
	| 'failure'
	| 'unranked'
	| 'no-team'
	| 'no-event'
	| 'roster-failure';
export const mockScenarios: readonly MockScenario[] = [
	'success',
	'completed',
	'empty',
	'failure',
	'unranked',
	'no-team',
	'no-event',
	'roster-failure',
];

export interface MockOptions {
	role?: 'admin' | 'member';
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
		roster: [],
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
	const seed = () => {
		const fixtures = scenario === 'empty' ? emptyFixtures() : createFixtures();
		if (options.role) fixtures.user.role = options.role;
		if (scenario === 'unranked') fixtures.standings = [];
		if (scenario === 'no-team') {
			fixtures.event.team = null;
			fixtures.user.team = null;
			fixtures.user.teamName = null;
		}
		return fixtures;
	};
	let selectionCleared = scenario === 'no-event';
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
			selectionCleared = scenario === 'no-event';
		},
		currentUser: () => respond(() => state.user),
		currentEvent: () =>
			respond(() => {
				if (selectionCleared)
					throw new DataSourceError('No tournament selected.', 'not-found');
				return state.event;
			}),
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
				selectionCleared = tournament === null;
				if (tournament)
					state.event = {
						id: tournament.key,
						name: tournament.name,
						team: state.event.team,
					};
			}),
		dataSources: () => respond(() => state.sources),
		listApiKeys: () => respond(() => state.apiKeys),
		listTeams: (eventId) =>
			respond(() => {
				if (scenario === 'roster-failure')
					throw new DataSourceError('Directory unavailable.', 'unavailable');
				return eventId === state.event.id ? state.roster : [];
			}),
		listStandings: (eventId) =>
			respond(() =>
				state.standings.filter((standing) => standing.eventId === eventId),
			),
		listQualificationRankings: (eventId, mode) =>
			respond(() =>
				rankingRows(
					state.standings,
					eventId,
					mode === 'record' ? 'record' : 'score',
				).map(({ standing, rank, value }) => {
					const [wins = 0, losses = 0, ties = 0] =
						standing.record?.split('-').map(Number) ?? [];
					return {
						teamNumber: standing.team.number,
						rank,
						value,
						record: { wins, losses, ties },
						includedMatches: standing.played ?? 0,
					};
				}),
			),
		matchStatus: (eventId) =>
			respond(() => {
				const schedule = eventId === state.event.id ? state.schedule : [];
				const team = state.event.team;
				if (scenario === 'completed')
					return {
						eventId,
						team,
						now: null,
						next: null,
						last: schedule.at(-1) ?? null,
						nowConfirmed: false,
					};
				return {
					eventId,
					team,
					nowConfirmed: true,
					now: schedule.find((m) => m.number === state.nowMatch) ?? null,
					next:
						schedule.find(
							(m) =>
								m.number > state.nowMatch &&
								team !== null &&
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
