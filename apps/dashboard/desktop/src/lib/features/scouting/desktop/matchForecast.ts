import { knownOfficialScore } from '@lovat/dashboard-core';
import { rules2026 } from '@lovat/games/2026';
import type { MatchPrediction } from '#lib/api/endpoints.ts';
import type { MatchLevel } from '#lib/data/model.ts';

export type MatchCardForecast = {
	blue: number | null;
	red: number | null;
	bonuses?: Record<'blue' | 'red', readonly [boolean, boolean, null]>;
};

export function projectMatchCard(
	eventId: string,
	level: MatchLevel,
	scores: Pick<MatchCardForecast, 'red' | 'blue'>,
): MatchCardForecast {
	const red = knownOfficialScore(scores.red);
	const blue = knownOfficialScore(scores.blue);
	if (
		!eventId.startsWith('2026') ||
		level !== 'qualification' ||
		red == null ||
		blue == null
	)
		return { red, blue };

	// Mirror the 2026 qualification forecast model in packages/games.
	// Its score thresholds approximate two bonuses; Traversal is not modeled.
	const flags = (score: number) =>
		[
			score >= rules2026.ranking.scoreBonusThresholds[0],
			score >= rules2026.ranking.scoreBonusThresholds[1],
			null,
		] as const;
	return { red, blue, bonuses: { red: flags(red), blue: flags(blue) } };
}

export function matchCardForecast(
	eventId: string,
	level: MatchLevel,
	response: MatchPrediction,
) {
	return projectMatchCard(eventId, level, {
		red: response.redAlliance.totalPoints,
		blue: response.blueAlliance.totalPoints,
	});
}
