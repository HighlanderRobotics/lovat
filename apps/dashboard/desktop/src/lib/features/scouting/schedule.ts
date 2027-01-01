import type {
	EventSchedule,
	ScheduleBreak,
	ScheduledMatch,
	StationScouting,
} from '#lib/data/model.ts';

export type MatchLevelFilter = 'Quals' | 'Elims';
export const matchLevelFilters: readonly MatchLevelFilter[] = [
	'Quals',
	'Elims',
];

export type ScheduleRow =
	| { kind: 'match'; match: ScheduledMatch }
	| { kind: 'break'; item: ScheduleBreak };

function clockTime(seconds: number) {
	return new Intl.DateTimeFormat('en-US', {
		hour: 'numeric',
		minute: '2-digit',
	})
		.formatToParts(new Date(seconds * 1000))
		.filter((part) => part.type !== 'dayPeriod')
		.map((part) => part.value)
		.join('')
		.trim();
}

function localDay(seconds: number) {
	const date = new Date(seconds * 1000);
	return new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate(),
	).getTime();
}

const stations = (match: ScheduledMatch): StationScouting[] => [
	...match.blueStations,
	...match.redStations,
];

/**
 * The status badge: completed matches say whether every station was scouted;
 * upcoming ones count down within the hour, otherwise show the day or time.
 */
export function matchBadge(match: ScheduledMatch, now: number): string {
	if (match.phase === 'completed')
		return stations(match).every((station) => station.submitted)
			? 'SCOUTED'
			: 'COMPLETED';
	if (match.phase === 'in-progress') return 'IN PROGRESS';
	if (match.startTime === null) return 'UPCOMING';
	const days = Math.round(
		(localDay(match.startTime) - localDay(now)) / 86_400_000,
	);
	if (days === 1) return 'TOMORROW';
	if (days > 1)
		return new Intl.DateTimeFormat('en-US', { weekday: 'long' })
			.format(new Date(match.startTime * 1000))
			.toUpperCase();
	const minutes = Math.max(1, Math.ceil((match.startTime - now) / 60));
	return minutes <= 60
		? `IN ${minutes} MIN`
		: new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })
				.format(new Date(match.startTime * 1000))
				.toUpperCase();
}

/** Completed matches open their results; upcoming ones open the predictor. */
export function matchDestination(
	match: ScheduledMatch,
): 'results' | 'prediction' | null {
	return match.phase === 'completed'
		? 'results'
		: match.phase === 'upcoming'
			? 'prediction'
			: null;
}

export function breakLabel(
	item: ScheduleBreak,
	matches: readonly ScheduledMatch[],
): { title: string; detail: string } {
	switch (item.kind) {
		case 'lunch':
			return {
				title: 'Break For Lunch',
				detail:
					item.startTime !== null && item.endTime !== null
						? `${clockTime(item.startTime)} - ${clockTime(item.endTime)}`
						: '',
			};
		case 'end-of-day':
			return {
				title: 'End Of Day',
				detail:
					item.endTime !== null
						? `Matches resume at ${clockTime(item.endTime)}`
						: 'Matches resume tomorrow',
			};
		case 'alliance-selection': {
			const after = matches.find((match) => match.key === item.afterMatch);
			return {
				title: 'Alliance Selection',
				detail: after
					? `Immediately after QM${after.number}`
					: 'After qualifications',
			};
		}
	}
}

export function reportsLabel(count: number) {
	return count === 1 ? '1 external report' : `${count} external reports`;
}

export interface ScheduleFilter {
	/** A team number, a team name or a match label. */
	team: string;
	/** Selected match levels; none selected shows every level. */
	levels: readonly string[];
	names?: ReadonlyMap<number, string>;
	/** When present, only matches involving a watched team are shown. */
	watchedTeams?: ReadonlySet<number>;
}

function matchesFilter(match: ScheduledMatch, filter: ScheduleFilter) {
	const level = match.level === 'qualification' ? 'Quals' : 'Elims';
	if (
		filter.watchedTeams &&
		![...match.red, ...match.blue].some((n) => filter.watchedTeams!.has(n))
	)
		return false;
	if (filter.levels.length && !filter.levels.includes(level)) return false;
	const term = filter.team.trim().toLowerCase();
	if (!term) return true;
	const type =
		match.level === 'qualification' ? 'qualification' : 'elimination';
	return (
		match.label.toLowerCase() === term ||
		(`${type} ${match.number}`.includes(term) && /[a-z]/.test(term)) ||
		[...match.red, ...match.blue].some(
			(number) =>
				String(number).startsWith(term) ||
				filter.names?.get(number)?.toLowerCase().includes(term),
		)
	);
}

/**
 * Matches in schedule order with breaks after the match they follow. Breaks only
 * appear in the unfiltered schedule, where they mark real gaps between matches.
 */
export function scheduleRows(
	schedule: EventSchedule,
	filter: ScheduleFilter,
): ScheduleRow[] {
	const narrowedLevels =
		filter.levels.length > 0 &&
		!matchLevelFilters.every((level) => filter.levels.includes(level));
	const filtered =
		!!filter.team.trim() || narrowedLevels || filter.watchedTeams !== undefined;
	const rows: ScheduleRow[] = [];
	for (const match of schedule.matches) {
		if (matchesFilter(match, filter)) rows.push({ kind: 'match', match });
		if (!filtered)
			for (const item of schedule.breaks)
				if (item.afterMatch === match.key) rows.push({ kind: 'break', item });
	}
	return rows;
}
