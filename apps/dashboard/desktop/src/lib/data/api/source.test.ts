import { describe, expect, it } from 'vitest';
import { GameMatchIdentity, MatchType } from '#lib/models/match.ts';
import type {
	MatchScheduleMatch,
	MatchScheduleTeamInfo,
} from '#lib/api/endpoints.ts';
import {
	createApiDataSource,
	scheduleFromApi,
	standingsFromApi,
	statusFromSchedule,
	type LovatReads,
} from '#lib/data/api/source.ts';

const info = (
	teamNumber: number,
	alliance: 'red' | 'blue',
	scouters: [string, boolean][] = [],
	externalReportCount = 0,
): MatchScheduleTeamInfo => ({
	teamNumber,
	alliance,
	scouters: scouters.map(([name, isScouted]) => ({ name, isScouted })),
	externalReportCount,
});

function match(
	type: MatchType,
	number: number,
	isFinished: boolean,
	red: number[],
	blue: number[],
): MatchScheduleMatch {
	return {
		identity: new GameMatchIdentity(type, number, '2026test'),
		isScouted: isFinished,
		isFinished,
		red: red.map((team, i) =>
			info(team, 'red', i === 0 ? [['Jack S', isFinished]] : []),
		) as MatchScheduleMatch['red'],
		blue: blue.map((team) => info(team, 'blue')) as MatchScheduleMatch['blue'],
	};
}

const matches = [
	match(MatchType.practice, 1, true, [1, 2, 3], [4, 5, 6]),
	match(MatchType.qualifier, 1, true, [8033, 2, 3], [4, 5, 6]),
	match(MatchType.qualifier, 2, false, [1, 2, 3], [4, 5, 6]),
	match(MatchType.qualifier, 3, false, [1, 2, 3], [4, 8033, 6]),
	match(MatchType.elimination, 1, false, [8033, 2, 3], [4, 5, 6]),
];

describe('scheduleFromApi', () => {
	it('drops practice matches and marks the first unfinished match as on the field', () => {
		const schedule = scheduleFromApi('2026test', matches);
		expect(schedule.matches.map((m) => [m.label, m.level, m.phase])).toEqual([
			['Q1', 'qualification', 'completed'],
			['Q2', 'qualification', 'in-progress'],
			['Q3', 'qualification', 'upcoming'],
			['E1', 'elimination', 'upcoming'],
		]);
		expect(schedule.matches[0]!.key).toBe('2026test_qm1');
		expect(schedule.matches.every((m) => m.startTime === null)).toBe(true);
		expect(schedule.breaks).toEqual([]);
	});

	it('maps each station’s scouters, submissions and external reports', () => {
		const multi = match(
			MatchType.qualifier,
			9,
			true,
			[10, 11, 12],
			[13, 14, 15],
		);
		multi.red[0] = info(
			10,
			'red',
			[
				['Jack S', true],
				['Leo K', false],
			],
			2,
		);
		multi.red[1] = info(11, 'red', [['Ted E', true]], 1);
		const [stations] = scheduleFromApi('e', [multi]).matches;
		expect(stations!.redStations).toEqual([
			{ team: 10, scouter: 'Jack S +1', submitted: false, externalReports: 2 },
			{ team: 11, scouter: 'Ted E', submitted: true, externalReports: 1 },
			{ team: 12, scouter: null, submitted: false, externalReports: 0 },
		]);
	});
});

describe('statusFromSchedule', () => {
	it('reports the match on the field and the team’s next unplayed match', () => {
		const status = statusFromSchedule(scheduleFromApi('e', matches), 8033);
		expect(status.now?.label).toBe('Q2');
		expect(status.next?.label).toBe('Q3');
		expect(status.next).not.toHaveProperty('redStations');
		expect(
			statusFromSchedule(scheduleFromApi('e', matches), 999).next,
		).toBeNull();
	});
});

describe('standingsFromApi', () => {
	it('names teams, keeps unknown values null and lists unranked teams last', () => {
		const standings = standingsFromApi(
			'e',
			[
				{ number: 2, rank: null, rankingPoints: null, matchesPlayed: 0 },
				{ number: 8033, rank: 1, rankingPoints: 20, matchesPlayed: 6 },
			],
			[{ number: 8033, name: 'Highlander Robotics' }],
		);
		expect(standings.map((s) => [s.team.number, s.rank])).toEqual([
			[8033, 1],
			[2, null],
		]);
		expect(standings[0]).toMatchObject({
			team: { name: 'Highlander Robotics' },
			record: null,
			averageScore: null,
			rankingPoints: 20,
			played: 6,
		});
		expect(standings[1]!.team.branding.logo).toBe(
			'https://avatars.frc.sh/teams/2.png',
		);
	});
});

describe('createApiDataSource', () => {
	const reads = (overrides: Partial<LovatReads> = {}): LovatReads => ({
		tournament: () => ({ key: '2026test', name: 'Test Regional' }),
		setTournament: () => {},
		teamNumber: async () => 8033,
		profile: async () => ({
			email: 'lead@example.com',
			username: 'Test Lead',
			team: { number: 8033, name: 'Highlander Robotics' },
			role: 'SCOUTING_LEAD',
		}),
		tournaments: async () => [
			{
				key: '2026test',
				name: 'Test Regional',
				location: 'Testville',
				date: null,
				isParticipant: true,
			},
			{
				key: '2019old',
				name: 'Old Regional',
				location: 'Elsewhere',
				date: new Date(2019, 2, 1),
				isParticipant: false,
			},
		],
		teamSource: async () => ({ mode: 'SPECIFIC_TEAMS', teams: [8033, 254] }),
		tournamentSource: async () => ['2026test'],
		apiKeys: async () => [
			{
				uuid: 'k1',
				name: 'Scoreboard',
				createdAt: '1970-01-01T00:00:10Z',
				lastUsed: null,
				requests: 3,
				user: { username: 'Test Lead' },
			},
		],
		rankings: async () => [],
		qualificationRankings: async () => [],
		teams: async () => [],
		matches: async () => matches,
		...overrides,
	});

	it('passes through a published one-based tournament week', async () => {
		const source = createApiDataSource(
			reads({
				tournament: () => ({ key: '2026test', name: 'Test Regional', week: 2 }),
			}),
		);
		await expect(source.currentEvent()).resolves.toEqual({
			id: '2026test',
			name: 'Test Regional',
			team: 8033,
			week: 2,
		});
	});

	it('reads the selected tournament and the signed-in team', async () => {
		const data = createApiDataSource(reads());
		expect(await data.currentEvent()).toEqual({
			id: '2026test',
			name: 'Test Regional',
			team: 8033,
		});
		expect((await data.matchStatus('2026test')).next?.label).toBe('Q3');
	});

	it('asks for a tournament but allows browsing without a team', async () => {
		await expect(
			createApiDataSource(reads({ tournament: () => null })).currentEvent(),
		).rejects.toMatchObject({ code: 'not-found' });
		await expect(
			createApiDataSource(
				reads({ teamNumber: async () => null }),
			).currentEvent(),
		).resolves.toMatchObject({ team: null });
	});

	it('keeps forms and assignments on the local mock', async () => {
		const data = createApiDataSource(reads());
		expect(data.kind).toBe('api');
		expect((await data.listForms()).length).toBeGreaterThan(0);
	});

	it('maps the profile, tournaments, data sources and API keys', async () => {
		const data = createApiDataSource(reads());
		expect(await data.currentUser()).toEqual({
			name: 'Test Lead',
			email: 'lead@example.com',
			team: 8033,
			teamName: 'Highlander Robotics',
			role: 'admin',
		});
		expect(await data.listTournaments()).toEqual([
			{
				key: '2026test',
				name: 'Test Regional',
				location: 'Testville',
				startDate: null,
				participant: true,
			},
			{
				key: '2019old',
				name: '2019 Old Regional',
				location: 'Elsewhere',
				startDate: new Date(2019, 2, 1).getTime() / 1000,
				participant: false,
			},
		]);
		expect((await data.listTournaments('elsewhere')).map((t) => t.key)).toEqual(
			['2019old'],
		);
		expect(await data.dataSources()).toEqual({
			teams: [8033, 254],
			tournaments: ['2026test'],
		});
		expect(await data.listApiKeys()).toEqual([
			{
				id: 'k1',
				name: 'Scoreboard',
				owner: 'Test Lead',
				createdAt: 10,
				lastUsed: null,
				requests: 3,
			},
		]);
	});

	it('stores the chosen tournament locally', async () => {
		const chosen: unknown[] = [];
		const data = createApiDataSource(
			reads({ setTournament: (t) => chosen.push(t?.key ?? null) }),
		);
		await data.selectTournament({
			key: '2026x',
			name: 'X',
			location: null,
			startDate: null,
			participant: false,
		});
		await data.selectTournament(null);
		expect(chosen).toEqual(['2026x', null]);
	});
});

describe('replacement API Home compatibility', () => {
	it('does not call the team-verified match endpoint without a team association', async () => {
		const forbidden = () => {
			throw new Error('must not request verified matches');
		};
		const status = await createApiDataSource({
			teamNumber: async () => null,
			matches: forbidden,
		} as unknown as LovatReads).matchStatus('e');
		expect(status).toEqual({
			eventId: 'e',
			team: null,
			now: null,
			next: null,
			nowConfirmed: false,
		});
	});
	it('reads the event roster independently from official rankings and rejects a capped directory', async () => {
		const data = createApiDataSource({
			teams: async () => [{ number: 2, name: 'Unranked' }],
			rankings: async () => [],
		} as unknown as LovatReads);
		expect(await data.listStandings('e')).toEqual([]);
		expect(await data.listTeams('e')).toMatchObject([
			{ number: 2, name: 'Unranked' },
		]);
		const capped = createApiDataSource({
			teams: async () =>
				Array.from({ length: 1000 }, (_, i) => ({
					number: i + 1,
					name: 'Team',
				})),
		} as unknown as LovatReads);
		await expect(capped.listTeams('e')).rejects.toMatchObject({
			code: 'unavailable',
		});
	});
});

it('coalesces simultaneous frontend roster reads without caching later refreshes', async () => {
	let requests = 0;
	const data = createApiDataSource({
		teams: async () => {
			requests++;
			return [{ number: 2, name: 'Team' }];
		},
		rankings: async () => [],
	} as unknown as LovatReads);
	await Promise.all([data.listStandings('e'), data.listTeams('e')]);
	expect(requests).toBe(1);
	await data.listTeams('e');
	expect(requests).toBe(2);
});

it('keeps the first unfinished match eligible as next when live play is unconfirmed', () => {
	const schedule = scheduleFromApi('e', [
		match(MatchType.qualifier, 1, false, [8033, 2, 3], [4, 5, 6]),
	]);
	const status = statusFromSchedule(schedule, 8033);
	expect(status.nowConfirmed).toBe(false);
	expect(status.next?.key).toBe(status.now?.key);
});

it('preserves event-local robot display identities without using the temporary number avatar', () => {
	const [standing] = standingsFromApi(
		'e',
		[{ number: 9971, rank: 2, rankingPoints: 12, matchesPlayed: 5 }],
		[
			{
				number: 9971,
				name: '8033B',
				robotBuildId: 'build-b',
				displayNumber: '8033B',
				parentTeamNumber: 8033,
			},
		],
	);
	expect(standing.team).toEqual({
		number: 9971,
		name: '8033B',
		branding: {},
		robotBuildId: 'build-b',
		displayNumber: '8033B',
		parentTeamNumber: 8033,
	});
});
