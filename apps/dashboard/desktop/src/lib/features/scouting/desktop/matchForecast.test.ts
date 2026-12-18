import { describe, expect, it } from 'vitest';
import { projectMatchCard } from './matchForecast.ts';

describe('desktop match bonus forecasts', () => {
	it('estimates both score bonuses without rounding into a threshold', () => {
		expect(
			projectMatchCard('2026casnf', 'qualification', { red: 400, blue: 240 })
				.bonuses,
		).toEqual({ red: [true, true, null], blue: [true, false, null] });
		expect(
			projectMatchCard('2026casnf', 'qualification', {
				red: 399.9,
				blue: 239.9,
			}).bonuses,
		).toEqual({ red: [true, false, null], blue: [false, false, null] });
	});

	it('does not forecast incomplete data, playoffs or another season', () => {
		const scores = { red: 400, blue: 240 };
		expect(
			projectMatchCard('2027casnf', 'qualification', scores).bonuses,
		).toBeUndefined();
		expect(
			projectMatchCard('2026casnf', 'elimination', scores).bonuses,
		).toBeUndefined();
		expect(
			projectMatchCard('2026casnf', 'qualification', { red: null, blue: 240 })
				.bonuses,
		).toBeUndefined();
	});
});
