/** Colors represent relative performance within the unfiltered picklist cohort. */
export type PerformanceRange = readonly [number, number];
export function performanceRange(
	values: ReadonlyArray<number | null | undefined>,
): PerformanceRange | undefined {
	const known = values.filter(
		(v): v is number => typeof v === 'number' && Number.isFinite(v),
	);
	return known.length ? [Math.min(...known), Math.max(...known)] : undefined;
}
export function lowerIsBetter(id: string, criterionWeight?: number) {
	if (criterionWeight !== undefined && criterionWeight !== 0)
		return criterionWeight < 0;
	if (
		/^(?:samples:|coverage:|official:(?:samples|coverage):|form:(?:observations|matches):)/.test(
			id,
		)
	)
		return false;
	return (
		id === 'rank' ||
		id === 'pick-rank' ||
		id === 'scoreSpread' ||
		id === 'opponentScore' ||
		id.endsWith(':opponentScore') ||
		id.startsWith('consistency:') ||
		id.startsWith('official:consistency:') ||
		id.startsWith('form:std:') ||
		/:(?:opponentScore|observedImmobile|immobile|immobileRole|noShows|penalties|fouls)$/i.test(
			id,
		) ||
		/(?:immobile|no.?show|penalt|foul)/i.test(id)
	);
}
export function performanceBackground(
	value: number | null | undefined,
	range: PerformanceRange | undefined,
	inverted = false,
): string | undefined {
	if (
		value == null ||
		!Number.isFinite(value) ||
		!range ||
		range[0] === range[1]
	)
		return undefined;
	const relative = Math.max(
		0,
		Math.min(1, (value - range[0]) / (range[1] - range[0])),
	);
	const strength = inverted ? 1 - relative : relative;
	const red = [184, 68, 82],
		purple = [147, 96, 224],
		neutral = [109, 96, 123];
	const distance = Math.abs(strength - 0.5) * 2;
	const target = strength >= 0.5 ? purple : red;
	const rgb = neutral.map((v, i) => Math.round(v + (target[i] - v) * distance));
	return (
		'rgba(' + rgb.join(',') + ',' + (0.16 + distance * 0.32).toFixed(2) + ')'
	);
}
export function recordScore(record: string | null | undefined): number | null {
	const match = record?.match(/^(\d+)\s*[–-]\s*(\d+)\s*[–-]\s*(\d+)$/);
	if (!match) return null;
	const [wins, losses, ties] = match.slice(1).map(Number),
		total = wins + losses + ties;
	return total > 0 ? (wins + 0.5 * ties) / total : null;
}
