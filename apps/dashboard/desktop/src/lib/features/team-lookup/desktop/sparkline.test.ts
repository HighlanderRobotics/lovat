import { describe, it, expect } from 'vitest';
import { sparkline } from './sparkline';
describe('sparkline', () => {
	it('renders sparse known points without bridging missing matches', () => {
		expect(sparkline([0, null, 8])).toEqual({
			count: 2,
			min: 0,
			max: 8,
			lines: [],
			dots: [
				{ x: 3, y: 23 },
				{ x: 97, y: 3 },
			],
		});
	});
	it('makes a single observed zero visible without inventing samples', () => {
		expect(sparkline([0])).toEqual({
			count: 1,
			min: 0,
			max: 0,
			lines: [],
			dots: [{ x: 50, y: 13 }],
		});
		expect(sparkline([null, undefined, NaN])).toEqual({
			count: 0,
			min: null,
			max: null,
			lines: [],
			dots: [],
		});
	});
	it('keeps contiguous observations as a line and singleton runs as dots', () => {
		expect(sparkline([0, 2, null, 4]).lines).toHaveLength(1);
		expect(sparkline([0, 2, null, 4]).dots).toEqual([{ x: 97, y: 3 }]);
	});
});
