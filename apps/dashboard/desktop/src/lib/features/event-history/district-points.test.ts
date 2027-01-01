import { expect, test } from 'vitest';
import {
	cutoffLabel,
	districtRankingRows,
	qualification,
	type DistrictPointsSnapshot,
} from './district-points.ts';

test('unavailable and zero provider cutoffs are not presented as ranks', () => {
	expect(cutoffLabel(0)).toBe('Unavailable');
	expect(cutoffLabel(undefined)).toBe('Unavailable');
	expect(cutoffLabel(45)).toBe('#45');
});

test('qualification does not infer outcomes from standings or assume missing flags are false', () => {
	expect(qualification(null, 'frc8033', 'dcmp')).toBe('Unavailable');
	const advancement = {
		teams: {
			frc8033: { dcmp: false, cmp: true, cmp_qualification: 'district_points' },
		},
		cutoffs: null,
	};
	expect(qualification(advancement, 'frc8033', 'dcmp')).toBe(
		'Not marked qualified',
	);
	expect(qualification(advancement, 'frc8033', 'cmp')).toBe(
		'Qualified: district points',
	);
	expect(qualification(advancement, 'frc8433', 'cmp')).toBe('Unavailable');
	const cutoffs = {
		dcmp_original: 30,
		dcmp_effective: 32,
		dcmp_declines: ['frc8033'],
		cmp_original: 8,
		cmp_effective: 8,
		cmp_declines: [],
		cmp_qualification: { frc8433: 'impact' },
	};
	expect(qualification({ ...advancement, cutoffs }, 'frc8033', 'dcmp')).toBe(
		'Declined',
	);
	expect(qualification({ teams: null, cutoffs }, 'frc8433', 'cmp')).toBe(
		'Qualified: impact',
	);
});
test('district rows preserve provider rank and total including optional adjustments', () => {
	const snapshot: DistrictPointsSnapshot = {
		eventKey: '2026casnf',
		event: { points: null, updatedAt: null },
		district: {
			key: '2026ca',
			name: 'California',
			seasonYear: 2026,
			rankingsUpdatedAt: null,
			advancementUpdatedAt: null,
			advancement: null,
			rankings: [
				{
					team_key: 'frc8433',
					rank: 10,
					rookie_bonus: 0,
					point_total: 40,
					event_points: [],
				},
				{
					team_key: 'frc8033',
					rank: 5,
					rookie_bonus: 0,
					point_total: 47,
					adjustments: -1,
					event_points: [
						{
							qual_points: 9,
							alliance_points: 12,
							elim_points: 20,
							award_points: 5,
							total: 46,
							event_key: '2026casnf',
							district_cmp: false,
						},
					],
				},
			],
		},
	};
	expect(districtRankingRows(snapshot, '').map((row) => row.rank)).toEqual([
		5, 10,
	]);
	expect(districtRankingRows(snapshot, '8033')[0]?.point_total).toBe(47);
	expect(districtRankingRows(snapshot, '803')).toEqual([]);
});
