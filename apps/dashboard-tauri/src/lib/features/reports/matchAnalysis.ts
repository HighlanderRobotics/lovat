import { lovatAPI, raise } from '#lib/api/client.ts';
export interface MatchMetric {
	value: number | Record<string, number> | null;
	samples: number;
	version: number;
}
interface Analysis {
	season: number;
	teams: Record<
		string,
		{
			timeline?: {
				matchKey: string;
				tournamentKey: string;
				metrics: Record<string, MatchMetric>;
			}[];
		}
	>;
}
/** One source-filtered analysis read for all six robots, with report deduplication on the server. */
export async function matchAnalysis(
	teams: number[],
	matchKey: string,
	eventId: string,
) {
	const r = await lovatAPI.post('/v3/analysis', {
		teams,
		season: 2026,
		metrics: [
			'robotRole',
			'autoPoints',
			'teleopPoints',
			'totalPoints',
			'totalFuelOutputted',
			'totalBallsFed',
		],
		timeline: true,
	});
	if (!r.ok) raise(r, 'Could not load match analysis.');
	const data = r.json<Analysis>();
	return Object.fromEntries(
		teams.map((team) => {
			const row = data.teams[String(team)]?.timeline?.find(
				(row) =>
					row.tournamentKey === eventId &&
					(row.matchKey === matchKey ||
						row.matchKey.startsWith(matchKey + '_')),
			);
			return [team, row?.metrics ?? {}];
		}),
	);
}
