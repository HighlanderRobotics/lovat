import { describe, expect, it } from 'vitest';
import { scoreDistribution } from './score-distribution';

describe('score distribution', () => {
	it('preserves zero and negative margins, excluding invalid or missing observations', () => {
		expect(
			scoreDistribution([null, 0, undefined, -10, 10, NaN, Infinity]),
		).toEqual({
			count: 3,
			average: 0,
			median: 0,
			min: -10,
			max: 10,
			deviation: Math.sqrt(200 / 3),
		});
	});
	it('calculates an even median without modifying the source', () => {
		const values = [10, 2, 6, 4];
		expect(scoreDistribution(values)).toEqual({
			count: 4,
			average: 5.5,
			median: 5,
			min: 2,
			max: 10,
			deviation: Math.sqrt(8.75),
		});
		expect(values).toEqual([10, 2, 6, 4]);
	});
	it('does not invent measurements for missing data', () => {
		expect(scoreDistribution([null, undefined, NaN])).toBeNull();
		expect(scoreDistribution([0])?.deviation).toBe(0);
	});
});
