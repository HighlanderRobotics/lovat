import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
import type { UserSummary } from '#lib/data/model.ts';
/** Colors represent relative performance within the unfiltered picklist cohort. */
type RGB = readonly [number, number, number];
type RGBA = readonly [number, number, number, number];
const shade = (rgb: RGB): readonly RGBA[] => [
	[...rgb, 0.1],
	[...rgb, 0.64],
];
const gradient = (...colors: RGB[]): RGBA[] =>
	colors.map((rgb) => [...rgb, 0.48]);
const rainbow = gradient(
	[184, 68, 82],
	[218, 117, 52],
	[219, 183, 58],
	[68, 173, 104],
	[53, 168, 189],
	[67, 116, 218],
	[147, 96, 224],
);
const palettes = {
	rainbow,
	'reverse-rainbow': [...rainbow].reverse(),
	gray: shade([152, 152, 152]),
	red: shade([184, 68, 82]),
	orange: shade([218, 117, 52]),
	yellow: shade([219, 183, 58]),
	green: shade([68, 173, 104]),
	blue: shade([67, 116, 218]),
	purple: shade([147, 96, 224]),
	pink: shade([215, 99, 166]),
	warm: gradient([184, 68, 82], [218, 117, 52], [219, 183, 58]),
	cool: gradient(
		[68, 173, 104],
		[53, 168, 189],
		[67, 116, 218],
		[147, 96, 224],
	),
} satisfies Record<string, readonly RGBA[]>;
export type PerformancePalette = 'off' | keyof typeof palettes;
export const performancePaletteOptions: {
	value: PerformancePalette;
	label: string;
}[] = [
	{ value: 'off', label: 'None' },
	{ value: 'rainbow', label: 'Rainbow' },
	{ value: 'reverse-rainbow', label: 'Reverse rainbow' },
	{ value: 'gray', label: 'Gray' },
	{ value: 'red', label: 'Red' },
	{ value: 'orange', label: 'Orange' },
	{ value: 'yellow', label: 'Yellow' },
	{ value: 'green', label: 'Green' },
	{ value: 'blue', label: 'Blue' },
	{ value: 'purple', label: 'Purple' },
	{ value: 'pink', label: 'Pink' },
	{ value: 'warm', label: 'Warm' },
	{ value: 'cool', label: 'Cool' },
];
export function normalizePerformancePalette(
	value: unknown,
): PerformancePalette {
	if (value === 'performance') return 'purple'; // Preserve the previously enabled setting.
	return (
		performancePaletteOptions.find((option) => option.value === value)?.value ??
		'off'
	);
}
const rgba = (color: RGBA) =>
	'rgba(' + color.slice(0, 3).join(',') + ',' + color[3].toFixed(2) + ')';
export function performanceLegend(
	palette: PerformancePalette,
): string | undefined {
	if (palette === 'off') return undefined;
	return 'linear-gradient(90deg,' + palettes[palette].map(rgba).join(',') + ')';
}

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
	palette: PerformancePalette = 'off',
): string | undefined {
	if (
		palette === 'off' ||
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
	const stops = palettes[palette];
	const position = strength * (stops.length - 1);
	const index = Math.min(Math.floor(position), stops.length - 2);
	const fraction = position - index;
	const from = stops[index],
		to = stops[index + 1];
	const interpolate = (i: number) => from[i] + (to[i] - from[i]) * fraction;
	return rgba([
		Math.round(interpolate(0)),
		Math.round(interpolate(1)),
		Math.round(interpolate(2)),
		interpolate(3),
	]);
}
export function recordScore(record: string | null | undefined): number | null {
	const match = record?.match(/^(\d+)\s*[–-]\s*(\d+)\s*[–-]\s*(\d+)$/);
	if (!match) return null;
	const [wins, losses, ties] = match.slice(1).map(Number),
		total = wins + losses + ties;
	return total > 0 ? (wins + 0.5 * ties) / total : null;
}

/** Same personal, account/team-scoped preference for Settings and every picklist. */
export function palettePartition(
	kind: 'api' | 'mock',
	user: UserSummary | undefined,
) {
	return !user
		? undefined
		: kind === 'mock'
			? 'demo'
			: `${user.team ?? 'none'}:${user.email}`;
}
export function readPerformancePalette(
	partition: string | undefined,
): PerformancePalette {
	return partition
		? normalizePerformancePalette(
				loadDraft(partition, 'picklist-performance-colors', 'off'),
			)
		: 'off';
}
export function writePerformancePalette(
	partition: string | undefined,
	palette: PerformancePalette,
) {
	return partition
		? saveDraft(partition, 'picklist-performance-colors', palette)
		: null;
}
