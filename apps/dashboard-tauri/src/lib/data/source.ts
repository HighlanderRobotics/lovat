import type {
	AssignmentChange,
	EventSchedule,
	EventSummary,
	FormSummary,
	MatchStatus,
	Scouter,
	TeamAssignment,
	TeamStanding,
} from '#lib/data/model.ts';

/**
 * The single boundary every Dashboard feature reads and writes through. The mock
 * adapter implements it in-process; a later API adapter can replace it without
 * changing screens.
 */
export interface DashboardDataSource {
	readonly kind: 'mock' | 'api';
	currentEvent(): Promise<EventSummary>;
	/** Standings for one event, ordered by official rank. */
	listStandings(eventId: string): Promise<TeamStanding[]>;
	/** The match on the field and the event team's next match. */
	matchStatus(eventId: string): Promise<MatchStatus>;
	/** Every scheduled match with its scouting state, and the breaks between sessions. */
	listSchedule(eventId: string): Promise<EventSchedule>;
	listForms(): Promise<FormSummary[]>;
	listScouters(): Promise<Scouter[]>;
	/** Targets of a team-scoped form, ordered by team number. Other targets return []. */
	listTeamAssignments(formId: string): Promise<TeamAssignment[]>;
	/** Applies every change or none, then returns the saved targets. */
	saveTeamAssignments(
		formId: string,
		changes: readonly AssignmentChange[],
	): Promise<TeamAssignment[]>;
}

export class DataSourceError extends Error {
	constructor(
		message: string,
		readonly code: 'unavailable' | 'invalid' | 'not-found',
	) {
		super(message);
		this.name = 'DataSourceError';
	}
}
