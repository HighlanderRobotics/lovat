import type {
	ApiKeySummary,
	AssignmentChange,
	DataSources,
	TournamentSummary,
	UserSummary,
	EventSchedule,
	EventSummary,
	FormSummary,
	MatchStatus,
	QualificationRanking,
	QualificationRankingMode,
	Scouter,
	TeamAssignment,
	TeamStanding,
	TeamSummary,
} from '#lib/data/model.ts';

/**
 * The single boundary every Dashboard feature reads and writes through. The mock
 * adapter implements it in-process; a later API adapter can replace it without
 * changing screens.
 */
export interface DashboardDataSource {
	readonly kind: 'mock' | 'api';
	currentUser(): Promise<UserSummary>;
	currentEvent(): Promise<EventSummary>;
	/** Tournaments matching `query`, the signed-in team's events first. */
	listTournaments(query?: string): Promise<TournamentSummary[]>;
	/** Switches the event every screen reads; null clears it. Local to this device. */
	selectTournament(tournament: TournamentSummary | null): Promise<void>;
	dataSources(): Promise<DataSources>;
	listApiKeys(): Promise<ApiKeySummary[]>;
	/** Standings for one event, ordered by official rank. */
	listStandings(eventId: string): Promise<TeamStanding[]>;
	listQualificationRankings(
		eventId: string,
		mode: QualificationRankingMode,
	): Promise<QualificationRanking[]>;
	/** Complete authorized event roster, independent of published rankings. Rejects if unavailable. */
	listTeams(eventId: string): Promise<TeamSummary[]>;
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
