import type { ScheduledMatch } from '#lib/data/model.ts';
import {
	officialMatchBonuses,
	officialMatchScores,
} from '#lib/features/team-lookup/public-results.ts';

export const bonusNames = ['Energized', 'Supercharged', 'Traversal'] as const;

function knownScore(score: number | null | undefined) {
	return score != null && Number.isFinite(score) && score >= 0 ? score : null;
}

export function matchScoreboard(
	eventId: string,
	match: Pick<ScheduledMatch, 'number' | 'level' | 'scores'>,
) {
	const snapshot = officialMatchScores(eventId, match.number, match.level);
	const red = knownScore(match.scores?.red.score);
	const blue = knownScore(match.scores?.blue.score);
	// An updated live score invalidates the old bonus snapshot.
	const snapshotMatchesLive =
		snapshot &&
		(red === null || red === snapshot.red) &&
		(blue === null || blue === snapshot.blue);
	const fallback = snapshotMatchesLive
		? officialMatchBonuses(eventId, match.number)
		: null;
	const showBonuses =
		match.level === 'qualification' &&
		eventId.startsWith('2026') &&
		(red !== null || blue !== null || snapshot !== null);
	function scoreFor(color: 'red' | 'blue', score: number | null) {
		const flags = match.scores?.[color].rankingBonuses;
		const knownFlags =
			flags?.length === bonusNames.length &&
			flags.every((flag) => typeof flag === 'boolean')
				? flags
				: null;
		return {
			score: score ?? snapshot?.[color] ?? null,
			bonuses: showBonuses ? (knownFlags ?? fallback?.[color] ?? null) : null,
		};
	}
	return {
		red: scoreFor('red', red),
		blue: scoreFor('blue', blue),
		showBonuses,
	};
}
