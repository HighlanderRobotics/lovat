import { describe, expect, it } from 'vitest';
import type { QualificationRanking } from '#lib/data/model.ts';
import { qualificationRecord } from './qualificationRecord.ts';

const result: QualificationRanking = {
	teamNumber: 8033,
	rank: 4,
	value: 0.7,
	record: { wins: 3, losses: 1, ties: 1 },
	includedMatches: 5,
};

describe('Team Lookup qualification record', () => {
	it('shows only the selected team’s complete wins–losses–ties', () => {
		expect(
			qualificationRecord([{ ...result, teamNumber: 114 }, result], 8033),
		).toBe('3-1-1');
		expect(qualificationRecord([result], 114)).toBeNull();
	});

	it('does not invent a record before qualifications are played', () => {
		expect(
			qualificationRecord(
				[
					{
						...result,
						value: null,
						includedMatches: 0,
						record: { wins: 0, losses: 0, ties: 0 },
					},
				],
				8033,
			),
		).toBeNull();
	});

	it('does not display incomplete or inconsistent results', () => {
		expect(qualificationRecord([{ ...result, value: null }], 8033)).toBeNull();
		expect(
			qualificationRecord([{ ...result, includedMatches: 6 }], 8033),
		).toBeNull();
	});
});
