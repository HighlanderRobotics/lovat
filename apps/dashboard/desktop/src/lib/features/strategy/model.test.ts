import { describe, expect, it } from 'vitest';
import { displayBoardPoint, portraitBoardPoint } from './model.ts';

describe('landscape whiteboard coordinates', () => {
	it('uses one saved coordinate system for landscape and portrait boards', () => {
		expect(displayBoardPoint([0, 0], true)).toEqual([0, 1]);
		expect(displayBoardPoint([1, 1], true)).toEqual([1, 0]);
		const sample: [number, number] = [0.4, 0.3];
		expect(
			portraitBoardPoint(displayBoardPoint(sample, true), true)[0],
		).toBeCloseTo(sample[0]);
		expect(
			portraitBoardPoint(displayBoardPoint(sample, true), true)[1],
		).toBeCloseTo(sample[1]);
		expect(displayBoardPoint(sample, false)).toEqual(sample);
	});
});
