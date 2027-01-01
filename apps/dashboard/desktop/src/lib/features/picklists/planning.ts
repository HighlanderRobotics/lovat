import { picklistWeights } from '#lib/metrics.ts';

export type SortDirection = 'ascending' | 'descending';
export type Sort = { key: string; direction: SortDirection } | null;
export function nextSort(sort: Sort, key: string): Sort {
	if (sort?.key !== key) return { key, direction: 'ascending' };
	return sort.direction === 'ascending'
		? { key, direction: 'descending' }
		: null;
}
export function sortPicklistRows<T>(
	rows: T[],
	sort: Sort,
	value: (row: T, key: string) => string | number | null | undefined,
): T[] {
	if (!sort) return rows;
	return [...rows].sort((a, b) => {
		const x = value(a, sort.key),
			y = value(b, sort.key);
		if (x == null) return y == null ? 0 : 1;
		if (y == null) return -1;
		const comparison =
			typeof x === 'number' && typeof y === 'number'
				? x - y
				: String(x).localeCompare(String(y), undefined, { numeric: true });
		return sort.direction === 'ascending' ? comparison : -comparison;
	});
}

export const tiers = ['', 'S', 'A', 'B', 'C', 'D'] as const;
export type Tier = (typeof tiers)[number];
export type Assessment = { tier: Tier; dnpReason: string };
export type Assessments = Record<number, Assessment>;
export const emptyAssessment: Assessment = { tier: '', dnpReason: '' };

export const roundCriteria = {
	first: {
		label: 'First pick',
		weights: {
			totalPoints: 10,
			autoPoints: 8,
			teleopPoints: 9,
			driverAbility: 7,
			climbResult: 6,
			scoringRate: 8,
		},
	},
	second: {
		label: 'Second pick',
		weights: {
			totalPoints: 6,
			autoPoints: 5,
			driverAbility: 9,
			climbResult: 7,
			feedingRate: 7,
			totalFuelFed: 6,
			defenseEffectiveness: 6,
		},
	},
	defensive: {
		label: 'Defensive pick',
		weights: {
			driverAbility: 9,
			defenseEffectiveness: 10,
			contactDefenseTime: 5,
			campingDefenseTime: 4,
			totalPoints: 3,
			climbResult: 5,
			feedingRate: 5,
		},
	},
} as const;
export function criteriaWeights(
	round: keyof typeof roundCriteria,
): Record<string, number> {
	const weights: Record<string, number> = roundCriteria[round].weights;
	return Object.fromEntries(
		picklistWeights.map(({ path, localizedName }) => [
			localizedName,
			weights[path] ?? 0,
		]),
	);
}

export function partnerRanks(teams: readonly number[]) {
	return new Map(teams.map((team, index) => [team, index + 1]));
}

export function rankDelta(
	original: number | undefined,
	comparison: number | undefined,
) {
	return original === undefined || comparison === undefined
		? null
		: original - comparison;
}
