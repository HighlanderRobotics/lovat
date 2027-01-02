import { expect, it } from 'vitest';
import {
	performanceRange,
	performanceBackground,
	lowerIsBetter,
	recordScore,
} from './performance-colors.ts';
it('colors best purple and worst red, and never colors missing or tied-only values', () => {
	const range = performanceRange([0, 10, null, NaN]);
	expect(performanceBackground(10, range)).toBe('rgba(147,96,224,0.48)');
	expect(performanceBackground(0, range)).toBe('rgba(184,68,82,0.48)');
	expect(performanceBackground(0, range, true)).toBe('rgba(147,96,224,0.48)');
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
