import { expect, it } from 'vitest';
import { allianceAnalysisParams, formatAnalysisValue } from './analysis.ts';

it('uses the alliance endpoint’s documented query keys', () => {
	expect(allianceAnalysisParams([8033, 1678, 254])).toEqual({
		teamOne: 8033,
		teamTwo: 1678,
		teamThree: 254,
	});
});

it('distinguishes unavailable analytics from measured zero', () => {
	expect(formatAnalysisValue(null, ' bps')).toBe('—');
	expect(formatAnalysisValue(Number.NaN, ' bps')).toBe('—');
	expect(formatAnalysisValue(0, ' bps')).toBe('0.0 bps');
	expect(formatAnalysisValue(182)).toBe('182.0');
});
