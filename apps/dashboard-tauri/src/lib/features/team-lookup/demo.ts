import type { LookupData, Report } from '#lib/features/team-lookup/model.ts';

const teams = [
	{ number: 8033, name: 'Highlander Robotics' },
	{ number: 114, name: 'Eaglestrike' },
	{ number: 5940, name: 'BREAD' },
	{ number: 7426, name: 'Pair of Dice Robotics' },
];
const observations = [
	{ id: 'steady', label: 'Consistent' },
	{ id: 'adjusted', label: 'Adjusted during match' },
	{ id: 'stopped', label: 'Stopped early' },
];
const sources = [
	{
		id: 'regional',
		label: 'San Francisco Regional',
		season: '2026',
		reportSources: ['regional'],
		build: 'regional',
	},
	{
		id: 'practice',
		label: 'Practice event',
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
				metrics:
					source.season === '2026'
						? {
								output: 40 - index * 4 + match * 3,
								recovery: match === 2 ? null : 3 + index + match / 2,
								reliability: 4 + (match % 2),
							}
						: { cycles: 10 + index + match, setup: 8 - index + match },
				breakdowns: {
					consistency:
						match === 4 ? null : observations[(match + index) % 3].id,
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
						control: match % 2 ? 4 : 5,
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
	photos: [],
	seasons: [
		{
			id: '2026',
			label: '2026',
			categories: [
				{
					id: 'performance',
					label: 'Performance',
					metrics: [
						{ id: 'output', label: 'Average output', direction: 'higher' },
						{
							id: 'recovery',
							label: 'Recovery time',
							units: 's',
							direction: 'lower',
						},
					],
				},
				{
					id: 'reliability',
					label: 'Reliability',
					metrics: [
						{
							id: 'reliability',
							label: 'Reliability rating',
							direction: 'higher',
						},
					],
				},
			],
			breakdowns: [
				{
					id: 'consistency',
					label: 'Match consistency',
					options: observations,
				},
			],
			forms: [
				{
					id: 'observations',
					label: 'Match observations',
					questions: [
						{
							id: 'highlights',
							label: 'Which strengths stood out?',
							kind: 'multiple',
							options: [
								{ id: 'drive', label: 'Driving' },
								{ id: 'cycle', label: 'Cycle speed' },
							],
						},
						{ id: 'control', label: 'Driver control', kind: 'rating' },
						{ id: 'notes', label: 'Scouter notes', kind: 'text' },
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
