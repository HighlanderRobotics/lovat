import { rules2026 } from '@lovat/games/2026';
import { metricCategories, breakdowns } from '#lib/metrics.ts';
import type { LookupData, Report } from '#lib/features/team-lookup/model.ts';

const teams = [
	{
		number: 8033,
		name: 'Highlander Robotics',
		logo: '/design-assets/3249a.png',
	},
	{ number: 114, name: 'Eaglestrike' },
	{ number: 5940, name: 'BREAD' },
	{ number: 7426, name: 'Pair of Dice Robotics' },
];
const categories = metricCategories.map((category, index) => ({
	id: `category-${index}`,
	label:
		category.localizedName === 'Score'
			? 'Scoring'
			: category.localizedName.replace(' & ', ' and '),
	metrics: category.metrics
		.filter((metric) => !metric.hideOverview)
		.map((metric) => ({
			id: metric.path,
			label: metric.abbreviatedLocalizedName,
			units: metric.valueToString ? '/5' : metric.units?.trim(),
			showRank: [
				'totalPoints',
				'autoPoints',
				'teleopPoints',
				'timeFeeding',
				'driverAbility',
				'totalDefenseTime',
				'defenseEffectiveness',
				'totalFuelOutputted',
			].includes(metric.path),
			direction: 'higher' as const,
		})),
}));
const configuredBreakdowns = breakdowns.map((breakdown) => ({
	id: breakdown.path,
	label: breakdown.localizedName,
	options: breakdown.segments.map((option) => ({
		id: option.path,
		label: option.localizedNameSingular,
	})),
}));
// The demo values are keyed by the catalog IDs so category reordering cannot change their meaning.
const sampleMetrics: Record<string, number> = {
	totalPoints: 365.2,
	autoPoints: 35.7,
	teleopPoints: 204.32,
	fuelPerSecond: 7.9,
	accuracy: 82,
	volleysPerMatch: 11.5,
	timeFeeding: 11,
	feedingRate: 8,
	feedsPerMatch: 4.9,
	totalBallsFed: 88,
	l1StartTime: 14,
	l2StartTime: 9,
	l3StartTime: 7,
	autoClimbStartTime: 5,
	contactDefenseTime: 9.7,
	driverAbility: 4.2,
	defenseEffectiveness: 2.4,
	campingDefenseTime: 0.3,
	totalDefenseTime: 10,
	totalFuelOutputted: 465.2,
	outpostIntakes: 0,
};
function sampleMetric(id: string, teamIndex: number, matchIndex: number) {
	const baseline = sampleMetrics[id];
	const climbLevel = {
		l1StartTime: 'L1',
		l2StartTime: 'L2',
		l3StartTime: 'L3',
	}[id as 'l1StartTime' | 'l2StartTime' | 'l3StartTime'];
	function observedBreakdown(path: string) {
		const i = configuredBreakdowns.findIndex((item) => item.id === path);
		const options = configuredBreakdowns[i]?.options ?? [];
		return options[(i + teamIndex + matchIndex) % options.length]?.id;
	}
	if (id === 'endgamePoints')
		return rules2026.endgamePoints[observedBreakdown('climbResult') ?? ''] ?? 0;
	if (climbLevel && observedBreakdown('climbResult') !== climbLevel)
		return null;
	if (
		id === 'autoClimbStartTime' &&
		observedBreakdown('autoClimb') === 'NOT_ATTEMPTED'
	)
		return null;
	const offsets = [0.04, -0.08, 0.03, 0.07, -0.06];
	const phase =
		[...id].reduce((sum, char) => sum + char.charCodeAt(0), teamIndex) %
		offsets.length;
	return baseline === undefined
		? null
		: Math.round(
				baseline *
					(1 - teamIndex * 0.085) *
					(1 + offsets[(phase + matchIndex) % offsets.length]) *
					100,
			) / 100;
}

const demoOverview = Object.fromEntries(
	teams.map((team, index) => [
		team.number,
		{
			rawLovatScore: Math.round(310.4 * (1 - index * 0.085) * 10) / 10,
			opr: Math.round(132.7 * (1 - index * 0.085) * 10) / 10,
			noShows: 0,
		},
	]),
);

const sources = [
	{
		id: 'regional',
		label: 'San Francisco Regional',
		displayName: 'Lovat Match Scouting',
		demoOverview,
		teamStandings: { 8033: { rank: 5, record: '5-2-0' } },
		season: '2026',
		reportSources: ['regional'],
		build: 'regional',
	},
	{
		id: 'practice',
		label: 'Practice event',
		demoOverview,
		season: '2026',
		reportSources: ['practice'],
		build: 'practice',
	},
	{
		id: 'archive',
		label: '2025 Archive',
		season: '2025',
		reportSources: ['archive'],
		build: 'competition',
	},
];
const reports: Report[] = sources.flatMap((source) =>
	teams.flatMap((team, index) =>
		Array.from<unknown, Report>(
			{ length: source.id === 'practice' ? 1 : 5 },
			(_, match) => ({
				id: `${source.id}-${team.number}-${match + 1}`,
				season: source.season,
				source: source.id,
				team: team.number,
				match: `Qualification ${match + 1}`,
				scouter: ['Jack S', 'Collin C', 'Leo K'][match % 3],
				event:
					source.id === 'regional'
						? match < 3
							? 'San Francisco District Event'
							: 'Glendale District Event'
						: source.label,
				note:
					source.season === '2026'
						? [
								'Kept cycles steady through traffic.',
								'Lost time to contact in the neutral zone, then recovered and finished the last scoring cycle.',
								'Drove through the trench reliably.',
								'Usually started feeding after the first cycle.',
								'Maintained control while crossing the bump.',
							][match]
						: undefined,
				canEditNote: match % 3 === 0,
				metrics:
					source.season === '2026'
						? {
								...Object.fromEntries(
									categories
										.flatMap((group) => group.metrics)
										.map((metric) => [
											metric.id,
											sampleMetric(metric.id, index, match),
										]),
								),
								recovery: match === 2 ? null : 3 + index + match / 2,
							}
						: { cycles: 10 + index + match, setup: 8 - index + match },
				breakdowns: {
					...Object.fromEntries(
						configuredBreakdowns.map((item, i) => [
							item.id,
							item.options[(i + index + match) % item.options.length]?.id ??
								null,
						]),
					),
				},
				forms: {
					observations: {
						highlights:
							match === 2 ? null : match % 2 ? ['drive', 'cycle'] : ['drive'],
						notes:
							match === 2
								? null
								: match % 2
									? 'Recovered quickly after contact.'
									: 'Maintained a steady pace.',
						control: match % 2 ? 6 : 5,
						electrical: match % 3 !== 1,
						photo:
							team.number === 8033 && source.id === 'regional' && match === 0
								? '/design-assets/baed9.png'
								: null,
					},
				},
			}),
		),
	),
);
export const demoLookup: LookupData = {
	teams,
	sources,
	reports,
	photos: [
		{
			team: 8033,
			season: '2026',
			build: 'regional',
			url: '/design-assets/baed9.png',
		},
	],
	seasons: [
		{
			id: '2026',
			label: '2026',
			categories: [
				...categories,
				{
					id: 'recovery',
					label: 'Recovery',
					metrics: [
						{
							id: 'recovery',
							label: 'Recovery time',
							units: 's',
							direction: 'lower',
						},
					],
				},
			],
			breakdowns: configuredBreakdowns,
			forms: [
				{
					id: 'observations',
					label: 'DCMP Pit Scouting',
					questions: [
						{
							id: 'control',
							label: 'Rate their electrical reliability',
							kind: 'rating',
							max: 10,
						},
						{ id: 'photo', label: 'Photo of their electrical', kind: 'photo' },
						{
							id: 'electrical',
							label: 'Have they broken so far?',
							kind: 'boolean',
						},
						{
							id: 'highlights',
							label: 'Which strengths stood out?',
							kind: 'multiple',
							options: [
								{ id: 'drive', label: 'Driving' },
								{ id: 'cycle', label: 'Cycle speed' },
							],
						},
						{ id: 'notes', label: 'Notes', kind: 'text' },
					],
				},
			],
		},
		{
			id: '2025',
			label: '2025',
			categories: [
				{
					id: 'performance',
					label: 'Performance',
					metrics: [
						{ id: 'cycles', label: 'Completed cycles', direction: 'higher' },
						{
							id: 'setup',
							label: 'Setup time',
							units: 's',
							direction: 'lower',
						},
					],
				},
			],
			breakdowns: [],
			forms: [],
		},
	],
};
