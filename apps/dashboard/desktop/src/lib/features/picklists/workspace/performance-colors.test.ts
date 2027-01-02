import { expect, it } from 'vitest';
import {
	performanceRange,
	performanceLegend,
	performancePaletteOptions,
	normalizePerformancePalette,
	performanceBackground,
	lowerIsBetter,
	recordScore,
} from './performance-colors.ts';
it('colors best strong purple and worst faint purple, and never colors missing or tied-only values', () => {
	const range = performanceRange([0, 10, null, NaN]);
	expect(performanceBackground(10, range, false, 'purple')).toBe(
		'rgba(147,96,224,0.64)',
	);
	expect(performanceBackground(0, range, false, 'purple')).toBe(
		'rgba(147,96,224,0.10)',
	);
	expect(performanceBackground(0, range, true, 'purple')).toBe(
		'rgba(147,96,224,0.64)',
	);
	expect(performanceBackground(null, range, false, 'purple')).toBeUndefined();
	expect(
		performanceBackground(10, performanceRange([10, 10]), false, 'purple'),
	).toBeUndefined();
});
it('respects lower-is-better and explicit picklist criteria', () => {
	expect(lowerIsBetter('pick-rank')).toBe(true);
	expect(lowerIsBetter('consistency:defenseEffectiveness')).toBe(true);
	expect(lowerIsBetter('scout:totalPoints')).toBe(false);
	expect(lowerIsBetter('scout:totalPoints', -2)).toBe(true);
	expect(lowerIsBetter('scoreSpread', 3)).toBe(false);
	expect(recordScore('8–4–0')).toBeCloseTo(8 / 12);
	expect(recordScore('0-0-0')).toBeNull();
});

it('uses progressively stronger shades of purple with matching legend', () => {
	const expected = [
		'rgba(147,96,224,0.10)',
		'rgba(147,96,224,0.19)',
		'rgba(147,96,224,0.28)',
		'rgba(147,96,224,0.37)',
		'rgba(147,96,224,0.46)',
		'rgba(147,96,224,0.55)',
		'rgba(147,96,224,0.64)',
	];
	expect(
		expected.map((_, i) => performanceBackground(i, [0, 6], false, 'purple')),
	).toEqual(expected);
	expect(
		expected.map((_, i) => performanceBackground(i, [0, 6], true, 'purple')),
	).toEqual([...expected].reverse());
	expect(performanceLegend('purple')).toBe(
		'linear-gradient(90deg,' + expected[0] + ',' + expected[6] + ')',
	);
});

it('supports all palettes, preserves legacy choices and defaults to none', () => {
	expect(performancePaletteOptions).toHaveLength(13);
	expect(normalizePerformancePalette(undefined)).toBe('off');
	expect(normalizePerformancePalette('unknown')).toBe('off');
	expect(normalizePerformancePalette('performance')).toBe('purple');
	expect(performanceBackground(5, [0, 10])).toBeUndefined();
	expect(performanceLegend('off')).toBeUndefined();
	for (const { value } of performancePaletteOptions.slice(1)) {
		expect(normalizePerformancePalette(value)).toBe(value);
		expect(performanceBackground(0, [0, 10], false, value)).not.toBe(
			performanceBackground(10, [0, 10], false, value),
		);
		expect(performanceBackground(0, [0, 10], true, value)).toBe(
			performanceBackground(10, [0, 10], false, value),
		);
		expect(performanceBackground(null, [0, 10], false, value)).toBeUndefined();
		expect(performanceBackground(5, [5, 5], false, value)).toBeUndefined();
		expect(performanceLegend(value)).toContain(
			performanceBackground(0, [0, 10], false, value),
		);
	}
	expect(performanceBackground(0, [0, 10], false, 'reverse-rainbow')).toBe(
		performanceBackground(10, [0, 10], false, 'rainbow'),
	);
	expect(performanceBackground(5, [0, 10], false, 'rainbow')).toBe(
		'rgba(68,173,104,0.48)',
	);
});

it('uses yellow for the weakest and red for the strongest warm values', () => {
	const colors = [
		'rgba(219,183,58,0.48)',
		'rgba(218,117,52,0.48)',
		'rgba(184,68,82,0.48)',
	];
	expect(
		colors.map((_, i) => performanceBackground(i, [0, 2], false, 'warm')),
	).toEqual(colors);
	expect(
		colors.map((_, i) => performanceBackground(i, [0, 2], true, 'warm')),
	).toEqual([...colors].reverse());
	expect(performanceLegend('warm')).toBe(
		'linear-gradient(90deg,' + colors.join(',') + ')',
	);
});
