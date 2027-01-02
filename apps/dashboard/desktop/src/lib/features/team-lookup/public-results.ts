import logoSeasons from '#lib/features/team-lookup/data/logo-seasons.json';
import bundledAvatars from '#lib/features/team-lookup/data/bundled-avatars.json';
import seasonMedia from '#lib/features/team-lookup/data/season-media.json';
import sanFrancisco from '#lib/features/team-lookup/data/2026casnf.json';
import lasVegas from '#lib/features/team-lookup/data/2026nvlv.json';
import qualificationBonuses from '#lib/features/team-lookup/data/2026-qualification-bonuses.json';
import { demoLookup } from '#lib/features/team-lookup/demo.ts';
import type {
	LookupData,
	Report,
	Season,
	Source,
} from '#lib/features/team-lookup/model.ts';

const events = [
	{
		id: '2026casnf',
		label: 'CA District San Francisco Event',
		...sanFrancisco,
	},
	{ id: '2026nvlv', label: 'Las Vegas Regional', ...lasVegas },
];
const photoTeams = new Set([
	114, 253, 649, 840, 841, 1323, 3970, 4904, 5104, 5171, 5507, 5700, 5940, 7426,
	7667, 8016, 8033,
]);

// San Francisco competitors are followed by the existing Las Vegas example.
export const publicTeams = events.flatMap((event) =>
	Object.entries(event.standings)
		.map(([number, record]) => ({
			...record,
			number: Number(number),
			event: event.id,
			eventName: event.label,
		}))
		.filter((team) => event.id === '2026casnf' || team.number === 7426)
		.sort((a, b) => a.rank - b.rank),
);

const existingLogos: Record<number, string> = {
	114: '/design-assets/c77fc.png',
	8033: '/design-assets/3249a.png',
};
export function publicTeamLogo(team: number) {
	return Object.hasOwn(logoSeasons, team) || bundledAvatars.includes(team)
		? `/team-logos/${team}.png`
		: existingLogos[team];
}

/** The team's primary 2026 robot photo, if one is bundled. */
export function publicRobotPhoto(team: number): string | undefined {
	return publicRobotPhotos(team)[0];
}

function publicRobotPhotos(team: number) {
	const extra = (seasonMedia as Record<string, string[][]>)[team] ?? [];
	return [
		...(photoTeams.has(team) ? [`/robot-photos/2026-${team}.jpg`] : []),
		...extra.map(([file]) => `/robot-photos/2026-${file}`),
	];
}

const season: Season = {
	id: '2026-public',
	label: '2026',
	categories: [
		{
			id: 'alliance-scoring',
			label: 'Alliance Scoring',
			metrics: [
				{
					id: 'scoreFor',
					label: 'Alliance score',
					units: 'pts',
					direction: 'higher',
				},
				{
					id: 'scoreAgainst',
					label: 'Opponent score',
					units: 'pts',
					direction: 'lower',
				},
				{
					id: 'margin',
					label: 'Score margin',
					units: 'pts',
					direction: 'higher',
				},
			],
		},
	],
	breakdowns: [
		{
			id: 'result',
			label: 'Match results',
			options: [
				{ id: 'win', label: 'Win' },
				{ id: 'loss', label: 'Loss' },
				{ id: 'tie', label: 'Tie' },
			],
		},
	],
	forms: [],
};

const sources: Source[] = events.map((event) => ({
	id: event.id,
	label: event.label,
	season: season.id,
	build: event.id,
	reportSources: [event.id],
	teamStandings: event.standings,
	eventUrl: `https://www.thebluealliance.com/event/${event.id}`,
}));

const reports = events.flatMap((event) =>
	event.qualifications.flatMap(
		([number, red, blue, redScore, blueScore]): Report[] => {
			// The bundled CSV records alliance totals. Each report keeps the full matchup.
			const match = `${event.id}_qm${number}`;
			return [
				{
					teams: red as number[],
					opponents: blue as number[],
					score: Number(redScore),
					against: Number(blueScore),
					color: 'Red',
				},
				{
					teams: blue as number[],
					opponents: red as number[],
					score: Number(blueScore),
					against: Number(redScore),
					color: 'Blue',
				},
			].flatMap(({ teams, opponents, score, against, color }) =>
				teams.map((team) => ({
					id: `${match}-${team}`,
					team,
					season: season.id,
					source: event.id,
					match: `Qualification ${number}`,
					event: event.label,
					officialMatch: {
						url: `https://www.thebluealliance.com/match/${match}`,
						teams,
						opponents,
						color,
					},
					metrics: {
						scoreFor: score,
						scoreAgainst: against,
						margin: score - against,
					},
					breakdowns: {
						result:
							score === against ? 'tie' : score > against ? 'win' : 'loss',
					},
				})),
			);
		},
	),
);

export const lookupData: LookupData = {
	teams: publicTeams.map(({ number, name }) => ({
		number,
		name,
		logo: publicTeamLogo(number),
	})),
	seasons: [season, ...demoLookup.seasons],
	sources: [...sources, ...demoLookup.sources],
	reports: [...reports, ...demoLookup.reports],
	photos: [
		...publicTeams.flatMap(({ number, event }) =>
			publicRobotPhotos(number).map((url) => ({
				team: number,
				season: season.id,
				build: event,
				url,
			})),
		),
		...demoLookup.photos,
	],
};

/** Published qualification scores from the existing official event snapshots. */
export function officialMatchScores(
	eventId: string,
	number: number,
	level: string,
) {
	if (level !== 'qualification') return null;
	const row = events
		.find((event) => event.id === eventId)
		?.qualifications.find((row) => row[0] === number);
	return row ? { red: Number(row[3]), blue: Number(row[4]) } : null;
}

// The Blue Alliance's filled/hollow bonus markers, in Energized, Supercharged,
// Traversal order, for the same published qualifications as the score snapshots.
// Each number encodes those three booleans; an absent match means unknown.
const bonusSnapshots: Record<
	string,
	Record<string, number[]>
> = qualificationBonuses;
export function officialMatchBonuses(eventId: string, number: number) {
	const masks = bonusSnapshots[eventId]?.[number];
	if (!masks) return null;
	const decode = (mask: number) => [1, 2, 4].map((bit) => (mask & bit) !== 0);
	return { red: decode(masks[0]!), blue: decode(masks[1]!) };
}
