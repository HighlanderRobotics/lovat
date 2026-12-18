import { describe, expect, it } from 'vitest';
import { createMockDataSource } from '#lib/data/mock/source.ts';
import type { ScheduledMatch } from '#lib/data/model.ts';
import {
	breakLabel,
	matchBadge,
	matchDestination,
	reportsLabel,
	scheduleRows,
} from '#lib/features/scouting/schedule.ts';

async function schedule() {
	const data = createMockDataSource();
	const event = await data.currentEvent();
	return data.listSchedule(event.id);
}

const station = (submitted: boolean) => ({
	team: 1,
	scouter: 'Jack S',
	submitted,
	externalReports: 0,
});
const match = (overrides: Partial<ScheduledMatch>): ScheduledMatch => ({
	key: 'e_qm1',
	label: 'Q1',
	number: 1,
	red: [1, 2, 3],
	blue: [4, 5, 6],
	startTime: 0,
	level: 'qualification',
	phase: 'completed',
	redStations: [station(true), station(true), station(true)],
	blueStations: [station(true), station(true), station(true)],
	...overrides,
});

describe('matchBadge', () => {
	const noon = new Date(2026, 11, 3, 12, 0).getTime() / 1000;

	it('marks completed matches scouted only when every station submitted', () => {
		expect(matchBadge(match({}), noon)).toBe('SCOUTED');
		expect(
			matchBadge(
				match({ redStations: [station(true), station(false), station(true)] }),
				noon,
			),
		).toBe('COMPLETED');
	});

	it('counts down within the hour, then shows a time, the next day or a weekday', () => {
		expect(matchBadge(match({ phase: 'in-progress' }), noon)).toBe(
			'IN PROGRESS',
		);
		const upcoming = (minutes: number) =>
			match({ phase: 'upcoming', startTime: noon + minutes * 60 });
		expect(matchBadge(upcoming(5), noon)).toBe('IN 5 MIN');
		expect(matchBadge(upcoming(0.2), noon)).toBe('IN 1 MIN');
		expect(matchBadge(upcoming(90), noon)).toBe('1:30 PM');
		expect(matchBadge(upcoming(20 * 60), noon)).toBe('TOMORROW');
		expect(matchBadge(upcoming(48 * 60), noon)).toBe('SATURDAY');
	});
});

describe('mock schedule', () => {
	it('separates played, current and upcoming matches and never submits early', async () => {
		const { matches } = await schedule();
		const now = matches.find((m) => m.phase === 'in-progress')!;
		expect(now.label).toBe('Q55');
		for (const m of matches) {
			expect(m.phase).toBe(
				m.number < 55
					? 'completed'
					: m.number === 55
						? 'in-progress'
						: 'upcoming',
			);
			if (m.phase !== 'completed')
				for (const s of [...m.redStations, ...m.blueStations]) {
					expect(s.submitted).toBe(false);
					expect(s.externalReports).toBe(0);
				}
			expect(m.blueStations.map((s) => s.team)).toEqual(m.blue);
			expect(m.redStations.map((s) => s.team)).toEqual(m.red);
		}
	});

	it('places lunch, the end of the day and alliance selection after their matches', async () => {
		const data = await schedule();
		const rows = scheduleRows(data, { team: '', levels: ['Quals', 'Elims'] });
		const after = (kind: string) => {
			const index = rows.findIndex(
				(row) => row.kind === 'break' && row.item.kind === kind,
			);
			const previous = rows[index - 1];
			return previous?.kind === 'match' ? previous.match.label : undefined;
		};
		expect(after('lunch')).toBe('Q60');
		expect(after('end-of-day')).toBe('Q66');
		expect(after('alliance-selection')).toBe('Q76');
		expect(rows.at(-1)).toMatchObject({ kind: 'break' });

		const lunch = data.breaks.find((b) => b.kind === 'lunch')!;
		const q61 = data.matches.find((m) => m.number === 61)!;
		expect(q61.startTime).toBe(lunch.endTime);
		expect(lunch.endTime! - lunch.startTime!).toBe(75 * 60);
		const resume = new Date(
			data.breaks.find((b) => b.kind === 'end-of-day')!.endTime! * 1000,
		);
		expect([resume.getHours(), resume.getMinutes()]).toEqual([8, 0]);
		expect(
			breakLabel(
				data.breaks.find((b) => b.kind === 'alliance-selection')!,
				data.matches,
			),
		).toEqual({
			title: 'Alliance Selection',
			detail: 'Immediately after QM76',
		});
		expect(
			breakLabel(
				data.breaks.find((b) => b.kind === 'end-of-day')!,
				data.matches,
			),
		).toEqual({ title: 'End Of Day', detail: 'Matches resume at 8:00' });
	});

	it('supports desktop match labels and team names without changing team-prefix filtering', async () => {
		const data = await schedule();
		const filtered = (team: string) =>
			scheduleRows(data, {
				team,
				levels: [],
				names: new Map([[8033, 'Highlander Robotics']]),
			});
		expect(filtered(' q54 ')).toMatchObject([
			{ kind: 'match', match: { number: 54 } },
		]);
		expect(filtered('Qualification 54')).toEqual(filtered('q54'));
		expect(filtered('highlander')).toEqual(filtered('8033'));
	});

	it('filters by team prefix and level, and hides breaks while filtering', async () => {
		const data = await schedule();
		const rows = scheduleRows(data, { team: '8033', levels: [] });
		expect(rows.every((row) => row.kind === 'match')).toBe(true);
		expect(rows.map((row) => row.kind === 'match' && row.match.number)).toEqual(
			[3, 7, 13, 20, 32, 37, 44, 49, 57, 63, 70, 75],
		);
		expect(scheduleRows(data, { team: '', levels: ['Elims'] })).toEqual([]);
		expect(scheduleRows(data, { team: '99999', levels: [] })).toEqual([]);
	});
});

describe('labels', () => {
	it('routes completed matches to results and upcoming ones to the predictor', () => {
		expect(matchDestination(match({}))).toBe('results');
		expect(matchDestination(match({ phase: 'upcoming' }))).toBe('prediction');
		expect(matchDestination(match({ phase: 'in-progress' }))).toBeNull();
	});

	it('pluralizes external reports', () => {
		expect(reportsLabel(1)).toBe('1 external report');
		expect(reportsLabel(2)).toBe('2 external reports');
	});
});
