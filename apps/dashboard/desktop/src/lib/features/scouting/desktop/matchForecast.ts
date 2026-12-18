import type { MatchPrediction } from '#lib/api/endpoints.ts';
import type { MatchLevel } from '#lib/data/model.ts';

export type MatchCardForecast = {
	blue: number | null;
	red: number | null;
	bonuses?: Record<'blue' | 'red', readonly [boolean, boolean, null]>;
};

function validNumber(value: number | null): value is number {
	return value != null && Number.isFinite(value) && value >= 0;
}

export function projectMatchCard(
	eventId: string,
	level: MatchLevel,
	scores: Pick<MatchCardForecast, 'red' | 'blue'>,
): MatchCardForecast {
	const red = validNumber(scores.red) ? scores.red : null;
	const blue = validNumber(scores.blue) ? scores.blue : null;
	if (
		!eventId.startsWith('2026') ||
		level !== 'qualification' ||
		red == null ||
		blue == null
	)
		return { red, blue };

	// Mirror the 2026 qualification forecast model in packages/games.
	// Its score thresholds approximate two bonuses; Traversal is not modeled.
	const flags = (score: number) => [score >= 240, score >= 400, null] as const;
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
