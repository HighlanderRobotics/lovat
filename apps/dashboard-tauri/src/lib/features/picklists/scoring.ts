import { demoLookup } from '#lib/features/team-lookup/demo.ts';

const metrics: Record<string, string> = {
	'Total Points': 'totalPoints',
	'Auto Points': 'autoPoints',
	'Teleop Points': 'teleopPoints',
	'Driver Ability': 'driverAbility',
	Defends: 'totalDefenseTime',
	'Endgame Result': 'endgameResult',
	'Defense Effectiveness': 'defenseEffectiveness',
	Feeds: 'feedsPerMatch',
	'Total Throughput': 'totalFuelOutputted',
	'Camping Defense Time': 'campingDefenseTime',
	'Contact Defense Time': 'contactDefenseTime',
};

export function picklistScores(
	teams: readonly number[],
	weights: Record<string, number>,
) {
	const reports = demoLookup.reports.filter(
		(report) => report.source === 'regional',
	);
	const scores = teams.map(() => ({ weighted: 0, weight: 0 }));
	for (const [label, key] of Object.entries(metrics)) {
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
