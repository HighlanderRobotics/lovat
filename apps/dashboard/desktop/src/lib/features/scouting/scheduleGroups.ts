import type { MatchScheduleMatch, ScoutSchedule } from '#lib/api/endpoints.ts';
import { MatchType } from '#lib/models/match.ts';
/** Source shifts use event-wide match ordinals, not assumed shift lengths. */
export function scheduleGroups(
	matches: MatchScheduleMatch[],
	shifts: ScoutSchedule['shifts'],
) {
	const boundaries = new Set([1, matches.length + 1]);
	for (const shift of shifts) {
		boundaries.add(Math.max(1, shift.start));
		boundaries.add(Math.min(matches.length + 1, shift.end + 1));
	}
	matches.forEach((match, index) => {
		if (index && match.identity.type !== matches[index - 1].identity.type)
			boundaries.add(index + 1);
	});
	const starts = [...boundaries]
		.filter((n) => n >= 1 && n <= matches.length + 1)
		.sort((a, b) => a - b);
	return starts.slice(0, -1).flatMap((start, index) => {
		const rows = matches.slice(start - 1, starts[index + 1] - 1);
		if (!rows.length) return [];
		const label =
			rows[0].identity.type === MatchType.qualifier ? 'Quals' : 'Eliminations';
		return [
			{
				label: `${label} ${rows[0].identity.number}–${rows.at(-1)!.identity.number}`,
				matches: rows,
			},
		];
	});
}
