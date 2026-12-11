import { demoLookup } from '#lib/features/team-lookup/demo.ts';

import { picklistWeights } from '#lib/metrics.ts';

// Demo reports use the Team Lookup metric names. The live API always receives
// the wire names in picklistWeights instead.
const reportMetricNames: Record<string, string> = {
	totalDefensiveTime: 'totalDefenseTime',
	totalFuelThroughput: 'totalFuelOutputted',
	scoringRate: 'fuelPerSecond',
};
const demoReports = demoLookup.reports.filter(
	(report) => report.source === 'regional',
);

export function picklistScores(
	teams: readonly number[],
	weights: Readonly<Record<string, number>>,
	reports: readonly Pick<
		(typeof demoReports)[number],
		'team' | 'metrics'
	>[] = demoReports,
) {
	const scores = teams.map(() => ({ weighted: 0, weight: 0 }));
	for (const { path, localizedName: label } of picklistWeights) {
		const key = reportMetricNames[path] ?? path;
		const weight = weights[label] ?? 3;
		if (!weight) continue;
		const averages = teams.map((team) => {
			const values = reports.flatMap((report) => {
				const value = report.metrics?.[key];
				return report.team === team && typeof value === 'number' ? [value] : [];
			});
			return values.length
				? values.reduce((sum, value) => sum + value, 0) / values.length
				: undefined;
		});
		const best = Math.max(0, ...averages.map((value) => value ?? 0));
		if (!best) continue;
		averages.forEach((value, index) => {
			if (value === undefined) return;
			scores[index].weighted += (value / best) * weight;
			scores[index].weight += weight;
		});
	}
	return Object.fromEntries(
		teams.map((team, index) => {
			const { weighted, weight } = scores[index];
			return [
				team,
				weight ? Math.round((1000 * weighted) / weight) / 10 : undefined,
			];
		}),
	);
}

/** Weighted rankings break ties by team number and put unscored teams last. */
export function rankedPicklistTeams(
	teams: readonly number[],
	scores: Readonly<Record<number, number | undefined>>,
) {
	const score = (team: number) => {
		const value = scores[team];
		return typeof value === 'number' && Number.isFinite(value)
			? value
			: -Infinity;
	};
	return [...teams].sort(
		(left, right) => score(right) - score(left) || left - right,
	);
}
