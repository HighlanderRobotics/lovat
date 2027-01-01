import {
	getApiKeys,
	getSourceTeamSettings,
	getSourceTournamentKeys,
	getTournaments,
	getMatches,
	getTeamRankings,
	getQualificationRankings,
	getTeamsAtTournament,
	getUserProfile,
	type ApiKeyRecord,
	type MatchScheduleMatch,
	type MatchScheduleTeamInfo,
	type TeamRanking,
} from '#lib/api/endpoints.ts';
import { MatchType } from '#lib/models/match.ts';
import {
	currentTournament,
	tournamentLabel,
	type Tournament,
} from '#lib/tournament.svelte.ts';
import { roleFromLegacy } from '#lib/contracts/roles.ts';
import type { LovatUserProfile, Team } from '#lib/models/types.ts';
import { teamSummary } from '#lib/data/mock/fixtures.ts';
import { createMockDataSource } from '#lib/data/mock/source.ts';
import { DataSourceError, type DashboardDataSource } from '#lib/data/source.ts';
import type {
	ApiKeySummary,
	DataSources,
	EventSchedule,
	TournamentSummary,
	UserSummary,
	EventSummary,
	MatchStatus,
	ScheduledMatch,
	StationScouting,
	TeamStanding,
	TeamSummary,
} from '#lib/data/model.ts';

/** The Lovat reads this adapter depends on; injectable so the mapping is testable offline. */
export interface LovatReads {
	tournament(): Pick<Tournament, 'key' | 'name' | 'week'> | null;
	setTournament(tournament: Tournament | null): void;
	teamNumber(): Promise<number | null>;
	profile(): Promise<LovatUserProfile>;
	/** Every tournament, the team's events and the nearest dates first. */
	tournaments(): Promise<Tournament[]>;
	teamSource(): Promise<{ mode: string; teams?: number[] }>;
	tournamentSource(): Promise<string[]>;
	apiKeys(): Promise<ApiKeyRecord[]>;
	rankings(eventId: string): Promise<TeamRanking[]>;
	qualificationRankings: typeof getQualificationRankings;
	teams(eventId: string): Promise<Team[]>;
	matches(eventId: string): Promise<MatchScheduleMatch[]>;
}

let allTournaments: Promise<Tournament[]> | undefined;

export const lovatReads: LovatReads = {
	tournament: () => currentTournament.value,
	setTournament: (tournament) => currentTournament.set(tournament),
	teamNumber: async () => (await getUserProfile()).team?.number ?? null,
	profile: getUserProfile,
	tournaments: () => {
		// The full list, sorted by the client like the existing picker; fetched once.
		allTournaments ??= getTournaments()
			.then((result) => result.tournaments)
			.catch((error: unknown) => {
				allTournaments = undefined;
				throw error;
			});
		return allTournaments;
	},
	teamSource: getSourceTeamSettings,
	tournamentSource: getSourceTournamentKeys,
	apiKeys: getApiKeys,
	rankings: getTeamRankings,
	qualificationRankings: getQualificationRankings,
	teams: getTeamsAtTournament,
	matches: getMatches,
};

/** Bundled logos and photos first, then the team's FRC avatar. */
function realTeam(number: number, name: string, alias?: Team): TeamSummary {
	if (alias?.robotBuildId && alias.displayNumber) return { number, name, branding: {}, displayNumber: alias.displayNumber, robotBuildId: alias.robotBuildId, parentTeamNumber: alias.parentTeamNumber };
	const team = teamSummary(number, name);
	team.branding.logo ??= `https://avatars.frc.sh/teams/${number}.png`;
	return team;
}

const seconds = (date: Date | string | null | undefined) =>
	date ? Math.floor(new Date(date).getTime() / 1000) : null;

export function userFromApi(profile: LovatUserProfile): UserSummary {
	const role = roleFromLegacy(profile.role);
	return {
		name: profile.username?.trim() || profile.email,
		email: profile.email,
		team: profile.team?.number ?? null,
		teamName: profile.team?.name ?? null,
		role: role === 'admin' || role === 'member' ? role : null,
		...(profile.switchTeams ? { switchTeams: profile.switchTeams } : {}),
		...(profile.canLinkGoogle === true ? { canLinkGoogle: true } : {}),
	};
}

export function tournamentFromApi(tournament: Tournament): TournamentSummary {
	return {
		key: tournament.key,
		// Events from other seasons carry their year, as in the existing picker.
		name: tournamentLabel(tournament),
		location: tournament.location ?? null,
		startDate: seconds(tournament.date),
		participant: !!tournament.isParticipant,
	};
}

export function sourcesFromApi(
	teams: { mode: string; teams?: number[] },
	tournaments: string[],
): DataSources {
	return {
		teams:
			teams.mode === 'THIS_TEAM'
				? 'this-team'
				: teams.mode === 'ALL_TEAMS'
					? 'all-teams'
					: [...(teams.teams ?? [])],
		tournaments: [...tournaments],
	};
}

export function apiKeyFromApi(key: ApiKeyRecord): ApiKeySummary {
	return {
		id: key.uuid,
		name: key.name,
		owner: key.user?.username ?? null,
		createdAt: seconds(key.createdAt) ?? 0,
		lastUsed: seconds(key.lastUsed),
		requests: key.requests,
	};
}

export function standingsFromApi(
	eventId: string,
	rankings: readonly TeamRanking[],
	teams: readonly { number: number; name: string; displayNumber?: string; robotBuildId?: string; parentTeamNumber?: number }[],
): TeamStanding[] {
	const names = new Map(teams.map((team) => [team.number, team]));
	return rankings
		.map((ranking) => ({
			team: realTeam(ranking.number, names.get(ranking.number)?.name ?? '', names.get(ranking.number)),
			eventId,
			rank: ranking.rank,
			record: null,
			rankingPoints: ranking.rankingPoints,
			played: ranking.matchesPlayed,
			averageScore: null,
		}))
		.sort(
			(a, b) =>
				(a.rank ?? Number.POSITIVE_INFINITY) -
				(b.rank ?? Number.POSITIVE_INFINITY),
		);
}

function station(info: MatchScheduleTeamInfo): StationScouting {
	return {
		team: info.teamNumber,
		// Shifts can put several scouts on one robot; name the first and count the rest
		// so the label fits its third of the alliance row.
		scouter: info.scouters.length
			? info.scouters[0]!.name +
				(info.scouters.length > 1 ? ` +${info.scouters.length - 1}` : '')
			: null,
		submitted:
			info.scouters.length > 0 &&
			info.scouters.every((scouter) => scouter.isScouted),
		externalReports: info.externalReportCount,
	};
}

/**
 * Lovat's schedule has no start times or breaks. The first unfinished match is
 * treated as the one on the field, as the existing app's Home does.
 */
export function scheduleFromApi(
	eventId: string,
	matches: readonly MatchScheduleMatch[],
): EventSchedule {
	const played = matches.filter(
		(match) => match.identity.type !== MatchType.practice,
	);
	const current = played.find((match) => !match.isFinished);
	return {
		eventId,
		matches: played.map((match): ScheduledMatch => {
			const qualification = match.identity.type === MatchType.qualifier;
			const number = match.identity.number;
			return {
				key: match.identity.toMediumKey(),
				scores: match.scores,
				label: `${qualification ? 'Q' : 'E'}${number}`,
				number,
				level: qualification ? 'qualification' : 'elimination',
				phase: match.isFinished
					? 'completed'
					: match === current
						? 'in-progress'
						: 'upcoming',
				red: match.red.map((team) => team.teamNumber),
				blue: match.blue.map((team) => team.teamNumber),
				redStations: match.red.map(station),
				blueStations: match.blue.map(station),
				startTime: null,
			};
		}),
		breaks: [],
	};
}

export function statusFromSchedule(
	schedule: EventSchedule,
	team: number | null,
): MatchStatus {
	const strip = ({
		redStations: _red,
		blueStations: _blue,
		level: _level,
		phase: _phase,
		...match
	}: ScheduledMatch) => match;
	const now = schedule.matches.find((match) => match.phase === 'in-progress');
	const last = schedule.matches
		.filter((match) => match.phase === 'completed')
		.at(-1);
	const next = schedule.matches.find(
		(match) =>
			match.phase !== 'completed' &&
			team !== null &&
			[...match.red, ...match.blue].includes(team),
	);
	return {
		eventId: schedule.eventId,
		team,
		nowConfirmed: false,
		now: now ? strip(now) : null,
		last: last ? strip(last) : null,
		next: next ? strip(next) : null,
	};
}

/**
 * Reads the event, rankings and schedule from Lovat's production API through the
 * signed-in client. Forms and assignments have no Lovat endpoints yet, so those
 * reads and writes stay on the local mock.
 */
export function createApiDataSource(
	reads: LovatReads = lovatReads,
	local: DashboardDataSource = createMockDataSource(),
): DashboardDataSource {
	async function event(): Promise<EventSummary> {
		const tournament = reads.tournament();
		if (!tournament)
			throw new DataSourceError(
				'Choose a tournament in Settings to see its schedule.',
				'not-found',
			);
		const team = await reads.teamNumber();
		return {
			id: tournament.key,
			name: tournament.name,
			team,
			...(tournament.week != null ? { week: tournament.week } : {}),
		};
	}
	// Bootstrap asks for names and the full directory together; share that read,
	// but do not retain successful responses as an unbounded/stale event cache.
	const pendingTeams = new Map<
		string,
		Promise<Team[]>
	>();
	function teams(eventId: string) {
		let pending = pendingTeams.get(eventId);
		if (!pending) {
			pending = reads
				.teams(eventId)
				.finally(() => pendingTeams.delete(eventId));
			pendingTeams.set(eventId, pending);
		}
		return pending;
	}
	const schedule = async (eventId: string) =>
		scheduleFromApi(eventId, await reads.matches(eventId));

	return {
		kind: 'api',
		currentUser: async () => userFromApi(await reads.profile()),
		currentEvent: event,
		listTournaments: async (query = '') => {
			const term = query.trim().toLowerCase();
			return (await reads.tournaments())
				.map(tournamentFromApi)
				.filter(
					(t) =>
						!term ||
						t.name.toLowerCase().includes(term) ||
						t.key.toLowerCase().includes(term) ||
						(t.location ?? '').toLowerCase().includes(term),
				)
				.slice(0, 100);
		},
		selectTournament: async (tournament) =>
			reads.setTournament(
				tournament && {
					key: tournament.key,
					name: tournament.name,
					location: tournament.location,
					date:
						tournament.startDate === null
							? null
							: new Date(tournament.startDate * 1000),
					isParticipant: tournament.participant,
				},
			),
		dataSources: async () => {
			const [teams, tournaments] = await Promise.all([
				reads.teamSource(),
				reads.tournamentSource(),
			]);
			return sourcesFromApi(teams, tournaments);
		},
		listApiKeys: async () => (await reads.apiKeys()).map(apiKeyFromApi),
		listTeams: async (eventId) => {
			const roster = await teams(eventId);
			// Rohan's catalog caps this legacy response at 1000 and supplies no cursor.
			if (roster.length >= 1000)
				throw new DataSourceError(
					'The event directory may be incomplete.',
					'unavailable',
				);
			return roster.map((team) => realTeam(team.number, team.name, team));
		},
		listStandings: async (eventId) => {
			const [rankings, roster] = await Promise.all([
				reads.rankings(eventId),
				teams(eventId).catch(() => []),
			]);
			return standingsFromApi(eventId, rankings, roster);
		},
		listQualificationRankings: (eventId, mode) =>
			reads.qualificationRankings(eventId, mode),
		matchStatus: async (eventId) => {
			const team = await reads.teamNumber();
			// The replacement match endpoint requires a verified team. Browsing the
			// session-authorized roster/rankings must still work without one.
			return team === null
				? { eventId, team, now: null, next: null, nowConfirmed: false }
				: statusFromSchedule(await schedule(eventId), team);
		},
		listSchedule: schedule,
		listForms: () => local.listForms(),
		listScouters: () => local.listScouters(),
		listTeamAssignments: (formId) => local.listTeamAssignments(formId),
		saveTeamAssignments: (formId, changes) =>
			local.saveTeamAssignments(formId, changes),
	};
}
