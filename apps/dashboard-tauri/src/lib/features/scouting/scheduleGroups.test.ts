import { it, expect } from 'vitest';
import { scheduleGroups } from './scheduleGroups.ts';
import { MatchType } from '#lib/models/match.ts';
import type { MatchScheduleMatch, ScoutSchedule } from '#lib/api/endpoints.ts';
it('uses real shift boundaries, including the final one-match shift', () => {
	const matches = Array.from({ length: 91 }, (_, i) => ({
		identity: {
			type: i < 77 ? MatchType.qualifier : MatchType.elimination,
			number: i < 77 ? i + 1 : i - 76,
		},
	})) as MatchScheduleMatch[];
	const ranges = [
		[1, 8],
		[9, 17],
		[18, 30],
		[31, 44],
		[45, 55],
		[56, 66],
		[67, 76],
		[77, 77],
	];
	const shifts = ranges.map(([start, end]) => ({
		start,
		end,
		teams: [[], [], [], [], [], []],
	})) as ScoutSchedule['shifts'];
	const groups = scheduleGroups(matches, shifts);
	expect(groups.map((g) => g.matches.length)).toEqual([
		8, 9, 13, 14, 11, 11, 10, 1, 14,
	]);
	expect(groups[1].label).toBe('Quals 9–17');
	expect(groups.at(-1)?.label).toBe('Eliminations 1–14');
});
it('keeps gaps and unscheduled assignments visible without inventing 12-match shifts', () => {
	const matches = Array.from({ length: 20 }, (_, i) => ({
		identity: { type: MatchType.qualifier, number: i + 1 },
	})) as MatchScheduleMatch[];
	expect(scheduleGroups(matches, []).map((g) => g.matches.length)).toEqual([
		20,
	]);
});
