import type {
	MatchSummary,
	ScheduledMatch,
	Scouter,
	StationScouting,
} from '#lib/data/model.ts';

/**
 * Deterministic scouting state for one station. A few stations have no
 * scouter or a missing report, so most played matches are fully scouted.
 * Nothing is submitted before a match is played.
 */
function station(
	team: number,
	match: number,
	slot: number,
	played: boolean,
	scouters: readonly Scouter[],
): StationScouting {
	const assigned = (match * 7 + slot) % 29 !== 0 && scouters.length > 0;
	return {
		team,
		scouter: assigned ? scouters[(match * 6 + slot) % scouters.length]!.name : null,
		submitted: played && assigned && (match * 5 + slot) % 19 !== 0,
		externalReports: played ? (match * 3 + slot) % 4 : 0,
	};
}

export function scheduledMatch(
	match: MatchSummary,
	nowMatch: number,
	scouters: readonly Scouter[],
): ScheduledMatch {
	const played = match.number < nowMatch;
	return {
		...match,
		level: 'qualification',
		phase: played
			? 'completed'
			: match.number === nowMatch
				? 'in-progress'
				: 'upcoming',
		blueStations: match.blue.map((team, slot) =>
			station(team, match.number, slot, played, scouters),
		),
		redStations: match.red.map((team, slot) =>
			station(team, match.number, slot + 3, played, scouters),
		),
	};
}
