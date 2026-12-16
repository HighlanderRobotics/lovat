import { numToStringRounded } from '#lib/metrics.ts';

export function allianceAnalysisParams(teams: readonly number[]) {
	return { teamOne: teams[0], teamTwo: teams[1], teamThree: teams[2] };
}

/** Missing analytics are unavailable, not a measured zero. */
export function formatAnalysisValue(value: unknown, unit = '') {
	return typeof value === 'number' && Number.isFinite(value)
		? numToStringRounded(value) + unit
		: '—';
}
