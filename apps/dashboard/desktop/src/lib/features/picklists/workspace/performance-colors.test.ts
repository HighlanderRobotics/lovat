import { expect, it } from 'vitest';
import {
	performanceRange,
	performanceLegend,
	performanceBackground,
	lowerIsBetter,
	recordScore,
} from './performance-colors.ts';
it('colors best strong purple and worst faint purple, and never colors missing or tied-only values', () => {
	const range = performanceRange([0, 10, null, NaN]);
	expect(performanceBackground(10, range)).toBe('rgba(147,96,224,0.64)');
	expect(performanceBackground(0, range)).toBe('rgba(147,96,224,0.10)');
	expect(performanceBackground(0, range, true)).toBe('rgba(147,96,224,0.64)');
	expect(performanceBackground(null, range)).toBeUndefined();
	expect(performanceBackground(10, performanceRange([10, 10]))).toBeUndefined();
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
	expect(expected.map((_, i) => performanceBackground(i, [0, 6]))).toEqual(
		expected,
	);
	expect(
		expected.map((_, i) => performanceBackground(i, [0, 6], true)),
	).toEqual([...expected].reverse());
	expect(performanceLegend).toBe(
		'linear-gradient(90deg,' + expected[0] + ',' + expected[6] + ')',
	);
});
