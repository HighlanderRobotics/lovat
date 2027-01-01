import { describe, expect, it } from 'vitest';
import type {
	UserSummary,
	ScheduledMatch,
	EventSchedule,
} from '#lib/data/model.ts';
import {
	localEventPartition,
	matchingWatchGroups,
	normalizeWatchGroups,
} from './model.ts';
import { scheduleRows } from '../schedule.ts';

const user: UserSummary = {
	email: 'test@example.com',
	name: 'Test',
	team: 8033,
	teamName: 'Test',
	role: 'member',
};
const groups = normalizeWatchGroups([
	{
		id: 'a',
		name: ' First pick ',
		color: 'green',
		teams: [1, 1, 3, 0, -1, '1'],
	},
	{ id: 'b', name: 'Defenders', color: 'purple', teams: [2, 4] },
	{ id: 'a', name: 'Duplicate', color: 'yellow', teams: [9] },
	{ id: 'bad', name: 'Bad', color: '__proto__', teams: [] },
]);
describe('watch groups', () => {
	it('normalizes persistent draft data and rejects unsupported colors and duplicate ids', () => {
		expect(groups).toEqual([
			{ id: 'a', name: 'First pick', color: 'green', teams: [1, 3] },
			{ id: 'b', name: 'Defenders', color: 'purple', teams: [2, 4] },
		]);
	});
	it('isolates account, active team, event and demo scopes', () => {
		const key = localEventPartition('api', user, '2026abc');
		expect(key).toBeTruthy();
		expect(
			localEventPartition(
				'api',
				{ ...user, email: 'other@example.com' },
				'2026abc',
			),
		).not.toBe(key);
		expect(
			localEventPartition('api', { ...user, team: 8433 }, '2026abc'),
		).not.toBe(key);
		expect(localEventPartition('api', user, '2026xyz')).not.toBe(key);
		expect(localEventPartition('api', undefined, '2026abc')).toBeNull();
		expect(localEventPartition('mock', user, '2026abc')).not.toBe(key);
	});
	it('highlights and filters matches across both alliances; does not show unrelated breaks', () => {
		const match = {
			key: 'a',
			label: 'Q1',
			number: 1,
			red: [1, 2],
			blue: [7, 3],
			phase: 'upcoming',
			level: 'qualification',
			redStations: [],
			blueStations: [],
			startTime: null,
		} satisfies ScheduledMatch;
		expect(
			matchingWatchGroups(match, groups).map((group) => group.teams),
		).toEqual([[1, 3], [2]]);
		const schedule = {
			eventId: 'event',
			matches: [
				match,
				{
					...match,
					key: 'b',
					label: 'Q2',
					number: 2,
					red: [5, 6],
					blue: [7, 8],
				},
			],
			breaks: [
				{ kind: 'lunch', afterMatch: 'a', startTime: null, endTime: null },
			],
		} satisfies EventSchedule;
		expect(
			scheduleRows(schedule, {
				team: '',
				levels: [],
				watchedTeams: new Set([3]),
			}),
		).toEqual([{ kind: 'match', match }]);
	});
});
