import { describe, expect, it } from 'vitest';
import { matchScoreboard } from './matchScoreboard.ts';

const qualification = { number: 15, level: 'qualification' } as const;

describe('post-match scoreboard ranking bonuses', () => {
	it('uses recorded flags in their original red/blue order', () => {
		expect(
			matchScoreboard('2026test', {
				...qualification,
				scores: {
					red: { score: 225, auto: 20, rankingBonuses: [true, false, true] },
					blue: { score: 96, auto: 12, rankingBonuses: [false, false, false] },
				},
			}),
		).toEqual({
			red: { score: 225, bonuses: [true, false, true] },
			blue: { score: 96, bonuses: [false, false, false] },
			showBonuses: true,
		});
	});

	it('uses the published San Francisco breakdown when legacy scores are missing', () => {
		expect(matchScoreboard('2026casnf', qualification)).toEqual({
			red: { score: 491, bonuses: [true, true, false] },
			blue: { score: 145, bonuses: [true, false, false] },
			showBonuses: true,
		});
	});

	it('does not mix stale snapshot bonuses with corrected live scores', () => {
		const scores = {
			red: { score: 488, auto: null },
			blue: { score: 145, auto: null },
		};
		expect(matchScoreboard('2026casnf', { ...qualification, scores })).toEqual({
			red: { score: 488, bonuses: null },
			blue: { score: 145, bonuses: null },
			showBonuses: true,
		});
	});

	it('distinguishes missing bonuses from zero, and hides bonuses on playoffs', () => {
		const scores = {
			red: { score: 0, auto: null },
			blue: { score: 58, auto: null },
		};
		expect(
			matchScoreboard('2026test', { ...qualification, scores }),
		).toMatchObject({
			red: { score: 0, bonuses: null },
			showBonuses: true,
		});
		expect(
			matchScoreboard('2026casnf', {
				...qualification,
				level: 'elimination',
				scores,
			}),
		).toMatchObject({
			red: { score: 0, bonuses: null },
			showBonuses: false,
		});
	});
});
