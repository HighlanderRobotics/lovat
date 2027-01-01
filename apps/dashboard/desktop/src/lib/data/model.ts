/**
 * Frontend-owned DTOs for the Dashboard data boundary. These are stable shapes for
 * screens and stores, not finalized API wire contracts (see LVT-371).
 */

export type TeamNumber = number;
export type FormTarget = 'team' | 'match' | 'alliance';

export interface EventSummary {
	id: string;
	name: string;
	/** One-based event week, when published. */
	week?: number;
	/** The signed-in team, whose matches Home and the Live Activity follow. */
	team: TeamNumber | null;
}

/** Visual identity for a team. Every field is optional; screens fall back to neutral styling. */
export interface TeamBranding {
	logo?: string;
	/** Logo tile background. */
	color?: string;
	/** Translucent tint used behind the team's row. */
	tint?: string;
	photo?: string;
}

export interface TeamSummary {
	displayNumber?: string;
	robotBuildId?: string;
	parentTeamNumber?: number;
	number: TeamNumber;
	name: string;
	branding: TeamBranding;
}

export interface TeamStanding {
	team: TeamSummary;
	eventId: string;
	/** Official rank; null before the event publishes rankings. */
	rank: number | null;
	/** Wins-losses-ties, e.g. `8-4-0`, when known. */
	record: string | null;
	rankingPoints: number | null;
	played: number | null;
	averageScore: number | null;
}

export type QualificationRankingMode = 'average-score' | 'record';

export interface QualificationRanking {
	teamNumber: TeamNumber;
	rank: number | null;
	value: number | null;
	record: { wins: number; losses: number; ties: number };
	includedMatches: number;
}

export interface FormSummary {
	id: string;
	name: string;
	owner: string;
	target: FormTarget;
	responseCount: number;
}

export interface Scouter {
	id: string;
	name: string;
}

/** One team target of a team-scoped form. `assignee` is a scouter name; null is the explicit unassigned pool. */
export interface TeamAssignment {
	formId: string;
	team: TeamSummary;
	assignee: string | null;
	/** A response exists for this target. Reassignment never clears it. */
	submitted: boolean;
}

export interface AssignmentChange {
	team: TeamNumber;
	assignee: string | null;
}

export interface MatchSummary {
	scores?: {
		red: {
			score: number | null;
			auto: number | null;
			fouls?: number;
			autoClimb?: number;
			climb?: number;
			rankingBonuses?: boolean[];
		};
		blue: {
			score: number | null;
			auto: number | null;
			fouls?: number;
			autoClimb?: number;
			climb?: number;
			rankingBonuses?: boolean[];
		};
	};
	/** e.g. `2026casnf_qm57`. */
	key: string;
	/** Short label, e.g. `Q57`. */
	label: string;
	number: number;
	red: TeamNumber[];
	blue: TeamNumber[];
	/** Scheduled start, seconds since 1970, when the schedule has one. */
	startTime: number | null;
}

/** What is on the field now, and the followed team's next match. */
export interface MatchStatus {
	eventId: string;
	team: TeamNumber | null;
	/** True only when the source confirms live play; legacy unfinished status is not live evidence. */
	nowConfirmed?: boolean;
	last?: MatchSummary | null;
	now: MatchSummary | null;
	next: MatchSummary | null;
}

export type MatchLevel = 'qualification' | 'elimination';
export type MatchPhase = 'completed' | 'in-progress' | 'upcoming';

/** One alliance station in a scheduled match, from the scouting side. */
export interface StationScouting {
	team: TeamNumber;
	/** The assigned scouter's name, or null when nobody is assigned. */
	scouter: string | null;
	/** The assigned scouter has submitted a report. Never true before the match is played. */
	submitted: boolean;
	/** Reports from other teams' scouts for this team in this match. */
	externalReports: number;
}

export interface ScheduledMatch extends MatchSummary {
	level: MatchLevel;
	phase: MatchPhase;
	redStations: StationScouting[];
	blueStations: StationScouting[];
}

export type ScheduleBreakKind = 'lunch' | 'end-of-day' | 'alliance-selection';

/** A pause in play, shown after the match it follows. */
export interface ScheduleBreak {
	kind: ScheduleBreakKind;
	/** Key of the match the break follows. */
	afterMatch: string;
	/** Seconds since 1970; the break's start, when known. */
	startTime: number | null;
	/** When play resumes, seconds since 1970, when known. */
	endTime: number | null;
}

export interface EventSchedule {
	eventId: string;
	matches: ScheduledMatch[];
	breaks: ScheduleBreak[];
}

export type UserRole = 'admin' | 'member';

/** The signed-in person. */
export interface UserSummary {
	canLinkGoogle?: boolean;
	switchTeams?: import('@lovat/dashboard-core').TeamSwitchOption[];
	name: string;
	email: string;
	team: TeamNumber | null;
	teamName: string | null;
	role: UserRole | null;
}

export interface TournamentSummary {
	key: string;
	name: string;
	location: string | null;
	/** Seconds since 1970, when known. */
	startDate: number | null;
	/** The signed-in team is registered for this event. */
	participant: boolean;
}

/** Whose scouting data analysis uses. */
export interface DataSources {
	teams: 'this-team' | 'all-teams' | TeamNumber[];
	tournaments: string[];
}

export interface ApiKeySummary {
	id: string;
	name: string;
	owner: string | null;
	/** Seconds since 1970. */
	createdAt: number;
	lastUsed: number | null;
	requests: number;
}
