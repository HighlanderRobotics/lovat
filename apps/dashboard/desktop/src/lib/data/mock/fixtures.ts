import sanFrancisco from '#lib/features/team-lookup/data/2026casnf.json';
import {
	publicRobotPhoto,
	publicTeamLogo,
	publicTeams,
} from '#lib/features/team-lookup/public-results.ts';
import type {
	ApiKeySummary,
	DataSources,
	TournamentSummary,
	UserSummary,
	EventSummary,
	FormSummary,
	MatchSummary,
	ScheduleBreak,
	ScheduleBreakKind,
	Scouter,
	TeamAssignment,
	TeamBranding,
	TeamStanding,
	TeamSummary,
} from '#lib/data/model.ts';

/** Everything the mock adapter serves. Built fresh for every reset, so mutations never leak between runs. */
export interface MockFixtures {
	event: EventSummary;
	standings: TeamStanding[];
	roster: TeamSummary[];
	forms: FormSummary[];
	scouters: Scouter[];
	assignments: Record<string, TeamAssignment[]>;
	/** Qualification schedule, ordered by match number. */
	schedule: MatchSummary[];
	/** Number of the qualification match on the field. */
	nowMatch: number;
	breaks: ScheduleBreak[];
	user: UserSummary;
	tournaments: TournamentSummary[];
	sources: DataSources;
	apiKeys: ApiKeySummary[];
}

/** Local fixture session; never used as an authenticated production identity. */
const DEMO_USER: UserSummary = {
	name: 'Jack Shim',
	email: 'demo.lead@example.com',
	team: 8033,
	teamName: 'Highlander Robotics',
	role: 'admin',
};

function demoTournaments(clock: number): TournamentSummary[] {
	const day = 86_400;
	return [
		{
			key: '2026casnf',
			name: 'CA District San Francisco Event',
			location: 'San Francisco',
			startDate: clock - 2 * day,
			participant: true,
		},
		{
			key: '2026cadcmp',
			name: 'FIRST California State Championship',
			location: 'Daly City',
			startDate: clock + 30 * day,
			participant: true,
		},
		{
			key: '2026caoak',
			name: 'CA District Oakland Event',
			location: 'Oakland',
			startDate: clock - 20 * day,
			participant: false,
		},
		{
			key: '2026nvlv',
			name: 'Las Vegas Regional',
			location: 'Las Vegas',
			startDate: clock - 40 * day,
			participant: false,
		},
	];
}

function demoApiKeys(clock: number): ApiKeySummary[] {
	return [
		{
			id: 'demo-key-1',
			name: 'Demo scoreboard',
			owner: 'Demo Lead',
			createdAt: clock - 30 * 86_400,
			lastUsed: clock - 3_600,
			requests: 1_204,
		},
		{
			id: 'demo-key-2',
			name: 'Demo spreadsheet sync',
			owner: 'Demo Lead',
			createdAt: clock - 10 * 86_400,
			lastUsed: null,
			requests: 0,
		},
	];
}

const EVENT: EventSummary = {
	id: '2026casnf',
	name: 'CA District San Francisco Event',
	week: 2,
	team: 8033,
};

/** The reference designs show this qualification on the field. */
export const NOW_MATCH = 55;
/** Minutes between scheduled qualification starts. */
const CYCLE_MINUTES = 7;

/** Breaks in the mock event day, each after the given qualification. */
const BREAKS: { after: number; kind: ScheduleBreakKind; minutes?: number }[] = [
	{ after: 60, kind: 'lunch', minutes: 75 },
	{ after: 66, kind: 'end-of-day' },
];
/** Qualifications resume at this local hour the next day. */
const RESUME_HOUR = 8;

/**
 * The published San Francisco qualification schedule. The current match starts at
 * `clock` (seconds), matches follow every seven minutes, lunch and the end of the
 * day pause play, and alliance selection follows the last qualification.
 */
function qualificationSchedule(clock: number): {
	schedule: MatchSummary[];
	breaks: ScheduleBreak[];
} {
	const rows = sanFrancisco.qualifications as [number, number[], number[]][];
	const last = Math.max(...rows.map(([number]) => number));
	const cycle = CYCLE_MINUTES * 60;
	const start = new Map<number, number>();
	const breaks: ScheduleBreak[] = [];
	const key = (number: number) => `${EVENT.id}_qm${number}`;
	let time = clock;
	for (let number = NOW_MATCH; number <= last; number++) {
		start.set(number, time);
		time += cycle;
		const pause = BREAKS.find((item) => item.after === number);
		if (pause?.kind === 'lunch') {
			const end = time + (pause.minutes ?? 60) * 60;
			breaks.push({
				kind: 'lunch',
				afterMatch: key(number),
				startTime: time,
				endTime: end,
			});
			time = end;
		} else if (pause?.kind === 'end-of-day') {
			const resume = new Date(time * 1000);
			resume.setDate(resume.getDate() + 1);
			resume.setHours(RESUME_HOUR, 0, 0, 0);
			const end = Math.floor(resume.getTime() / 1000);
			breaks.push({
				kind: 'end-of-day',
				afterMatch: key(number),
				startTime: time,
				endTime: end,
			});
			time = end;
		}
	}
	breaks.push({
		kind: 'alliance-selection',
		afterMatch: key(last),
		startTime: time,
		endTime: null,
	});
	for (let number = NOW_MATCH - 1; number >= 1; number--)
		start.set(number, start.get(number + 1)! - cycle);
	return {
		schedule: rows.map(([number, red, blue]) => ({
			key: key(number),
			label: `Q${number}`,
			number,
			red: [...red],
			blue: [...blue],
			startTime: start.get(number) ?? null,
		})),
		breaks,
	};
}

/** Logo tiles from the Magnolia v2 reference designs. Other teams use their robot photo or neutral styling. */
const branding: Record<number, TeamBranding> = {
	114: {
		logo: '/design-assets/c77fc.png',
		color: '#0201ff',
		tint: 'rgba(2, 1, 255, 0.25)',
	},
	5940: {
		logo: '/design-assets/1fb01.png',
		color: '#ffe0bb',
		tint: 'rgba(255, 224, 187, 0.25)',
	},
	8033: {
		logo: '/design-assets/3249a.png',
		color: '#ffffff',
		tint: 'rgba(53, 8, 104, 0.25)',
	},
	7426: {
		logo: '/design-assets/a4eeb.png',
		color: '#dcab26',
		tint: 'rgba(220, 171, 38, 0.25)',
	},
};

export const SCOUTERS: readonly Scouter[] = [
	'Jack S',
	'Collin C',
	'Leo K',
	'Ted E',
	'Cassie C',
].map((name) => ({ id: name.toLowerCase().replace(/\s+/g, '-'), name }));

export const FORMS: readonly FormSummary[] = [
	{
		id: 'dcmp-pit',
		name: 'DCMP Pit Scouting',
		owner: 'Collin C',
		target: 'team',
		responseCount: 45,
	},
	{
		id: 'dcmp-super',
		name: 'DCMP Super Scouting',
		owner: 'Jack S',
		target: 'match',
		responseCount: 234,
	},
	{
		id: 'sf-pit',
		name: 'SF Pit Scouting',
		owner: 'Collin C',
		target: 'team',
		responseCount: 5,
	},
	{
		id: 'dcmp-break',
		name: '[WIP] Break Scouting',
		owner: 'John R',
		target: 'alliance',
		responseCount: 0,
	},
];

/** Assignments shown in the reference design, kept so the familiar rows read the same. */
const designed: Record<
	number,
	{ assignee: string | null; submitted: boolean }
> = {
	114: { assignee: 'Collin C', submitted: true },
	5940: { assignee: 'Jack S', submitted: false },
	8033: { assignee: null, submitted: false },
	7426: { assignee: 'Collin C', submitted: false },
};

export function teamSummary(number: number, name: string): TeamSummary {
	const photo = publicRobotPhoto(number);
	// Reference-design tiles first, then the team's FRC avatar.
	const logo = branding[number]?.logo ?? publicTeamLogo(number);
	return {
		number,
		name,
		branding: {
			...branding[number],
			...(logo ? { logo } : {}),
			...(photo ? { photo } : {}),
		},
	};
}

function eventTeams(): TeamSummary[] {
	const teams = publicTeams
		.filter((team) => team.event === EVENT.id)
		.map((team) => teamSummary(team.number, team.name));
	// 7426 appears in the reference designs but competed elsewhere; keep it as a pit target.
	const extra = publicTeams.find((team) => team.number === 7426);
	if (extra && !teams.some((team) => team.number === 7426))
		teams.push(teamSummary(extra.number, extra.name));
	return teams.sort((a, b) => a.number - b.number);
}

/**
 * Deterministic seed: reference-design teams keep their designed state; every other
 * team cycles through the first two scouters, leaves every fifth team unassigned,
 * and marks every third assigned team as submitted.
 */
function seedAssignments(formId: string): TeamAssignment[] {
	return eventTeams().map((team, index) => {
		const preset = designed[team.number];
		if (preset) return { formId, team, ...preset };
		const assignee = index % 5 === 4 ? null : SCOUTERS[index % 2]!.name;
		return {
			formId,
			team,
			assignee,
			submitted: assignee !== null && index % 3 === 0,
		};
	});
}

/** `clock` (seconds since 1970) anchors the schedule; tests pass a fixed value. */
export function createFixtures(
	clock = Math.floor(Date.now() / 1000),
): MockFixtures {
	const standings: TeamStanding[] = publicTeams
		.filter((team) => team.event === EVENT.id)
		.map((team) => ({
			team: teamSummary(team.number, team.name),
			eventId: team.event,
			rank: team.rank,
			record: team.record,
			rankingPoints: team.rankingPoints,
			played: team.played,
			averageScore: team.average,
		}))
		.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
	return {
		event: { ...EVENT },
		standings,
		roster: standings.map((row) => row.team),
		forms: FORMS.map((form) => ({ ...form })),
		scouters: SCOUTERS.map((scouter) => ({ ...scouter })),
		assignments: Object.fromEntries(
			FORMS.filter((form) => form.target === 'team').map((form) => [
				form.id,
				seedAssignments(form.id),
			]),
		),
		...qualificationSchedule(clock),
		nowMatch: NOW_MATCH,
		user: { ...DEMO_USER },
		tournaments: demoTournaments(clock),
		sources: { teams: 'all-teams', tournaments: ['2026casnf'] },
		apiKeys: demoApiKeys(clock),
	};
}
