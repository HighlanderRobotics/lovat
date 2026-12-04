import type { TeamStanding } from '#lib/data/model.ts';

export type RankingMode = 'official' | 'score' | 'record';
export const rankingModes: { mode: RankingMode; label: string }[] = [
	{ mode: 'official', label: 'Official Rank' },
	{ mode: 'score', label: 'Average Score' },
	{ mode: 'record', label: 'Record' },
];
export function rankingMode(route: string): RankingMode {
	return route.includes('.score')
		? 'score'
		: route.includes('.record')
			? 'record'
			: 'official';
}
/** Record mode orders by wins / played games. Unknown or unplayed records stay missing. */
export function rankingValue(
	row: TeamStanding,
	mode: RankingMode,
): number | null {
	if (mode === 'official') return row.rank;
	if (mode === 'score') return row.averageScore;
	if (!row.record || !/^\d+-\d+-\d+$/.test(row.record)) return null;
	const [wins, losses, ties] = row.record.split('-').map(Number);
	const played = wins + losses + ties;
	return played ? wins / played : null;
}
/** Compatibility projection until events.rankings provides ordered, revisioned modes. */
export function rankingRows(
	standings: readonly TeamStanding[],
	eventId: string,
	mode: RankingMode,
	query = '',
) {
	const sorted = standings
		.filter((row) => row.eventId === eventId)
		.slice()
		.sort((a, b) => {
			const av = rankingValue(a, mode),
				bv = rankingValue(b, mode);
			if (av === null && bv !== null) return 1;
			if (bv === null && av !== null) return -1;
			return (
				(av !== null && bv !== null
					? mode === 'official'
						? av - bv
						: bv - av
					: 0) || a.team.number - b.team.number
			);
		});
	let previous: number | null = null;
	let rank: number | null = null;
	const term = query.trim().toLocaleLowerCase();
	return sorted
		.map((standing, index) => {
			const value = rankingValue(standing, mode);
			if (mode === 'official') rank = standing.rank;
			else if (value === null) rank = null;
			else if (value !== previous) rank = index + 1;
			previous = value;
			return { standing, rank, value };
		})
		.filter(
			({ standing }) =>
				!term ||
				`${standing.team.number} ${standing.team.name}`
					.toLocaleLowerCase()
					.includes(term),
		);
}
