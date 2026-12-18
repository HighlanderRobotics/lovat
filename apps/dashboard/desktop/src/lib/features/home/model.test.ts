import { describe, expect, it } from 'vitest';
import {
	searchTeams,
	leadingTeams,
	matchCards,
	desktopMatchSlots,
} from './model.ts';
import type {
	TeamSummary,
	TeamStanding,
	MatchStatus,
} from '#lib/data/model.ts';
const team = (number: number, name = `Team ${number}`): TeamSummary => ({
	number,
	name,
	branding: {},
});
const standing = (
	number: number,
	rank: number | null,
	eventId = 'e',
): TeamStanding => ({
	team: team(number),
	rank,
	eventId,
	record: null,
	rankingPoints: null,
	played: null,
	averageScore: null,
});
const match = (number: number) => ({
	key: `e_qm${number}`,
	label: `Q${number}`,
	number,
	red: [1, 2, 3],
	blue: [4, 5, 6],
	startTime: null,
});
describe('Home projections', () => {
	it('searches the full roster with exact numbers before prefixes before normalized names', () => {
		const teams = [
			team(8033, 'Other'),
			team(33, 'Ａlpha   Robotics'),
			team(8, 'Team 803'),
			team(803),
		];
		expect(searchTeams(teams, '803').map((team) => team.number)).toEqual([
			803, 8033, 8,
		]);
		expect(
			searchTeams(teams, ' alpha  ROBOTICS ').map((team) => team.number),
		).toEqual([33]);
		expect(searchTeams(teams, '')).toEqual([]);
		expect(teams[0].number).toBe(8033);
	});
	it('never invents official rankings or includes another event', () => {
		expect(
			leadingTeams(
				[
					standing(1, null),
					standing(2, 2),
					standing(3, 1, 'other'),
					standing(4, 1),
				],
				'e',
			).map((row) => row.team.number),
		).toEqual([4, 2]);
	});
	it('requires explicit live evidence and retains opaque match keys', () => {
		const status: MatchStatus = {
			eventId: 'e',
			team: 8033,
			now: match(1),
			next: match(2),
			nowConfirmed: false,
		};
		expect(
			matchCards(status, 'e').map((card) => [card.label, card.match.key]),
		).toEqual([
			['Next scheduled match', 'e_qm1'],
			['Up next for 8033', 'e_qm2'],
		]);
		expect(matchCards({ ...status, nowConfirmed: true }, 'e')[0].label).toBe(
			'Now playing',
		);
		expect(matchCards(status, 'other')).toEqual([]);
		expect(matchCards({ ...status, next: status.now }, 'e')).toHaveLength(1);
		expect(matchCards({ ...status, team: null }, 'e')).toHaveLength(1);
	});
});

it('shows the last completed match when no scheduled matches remain', () => {
	const status: MatchStatus = {
		eventId: 'e',
		team: 8033,
		now: null,
		next: null,
		last: match(91),
	};
	expect(matchCards(status, 'e')).toEqual([
		{ match: status.last, label: 'Last match', confirmed: false },
	]);
});

it('projects the desktop slots without guessing a live match or a result', () => {
	const played = {
		...match(3),
		level: 'qualification' as const,
		phase: 'completed' as const,
		blueStations: [],
		redStations: [],
	};
	const upcoming = {
		...match(5),
		level: 'qualification' as const,
		phase: 'upcoming' as const,
		blueStations: [],
		redStations: [],
	};
	const context: MatchStatus = {
		eventId: 'e',
		team: 8033,
		now: match(4),
		nowConfirmed: true,
		next: match(7),
	};
	expect(
		desktopMatchSlots(
			context,
			{ eventId: 'e', matches: [played, upcoming], breaks: [] },
			'e',
		).map(({ kind, match }) => [kind, match.number]),
	).toEqual([
		['last', 3],
		['current', 4],
		['next', 5],
		['followed', 7],
	]);
	expect(
		desktopMatchSlots({ ...context, nowConfirmed: false }, undefined, 'e').map(
			({ kind }) => kind,
		),
	).toEqual(['next', 'followed']);
	expect(desktopMatchSlots(context, undefined, 'other')).toEqual([]);
});
