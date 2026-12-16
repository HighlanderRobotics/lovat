import type {
	MatchStatus,
	MatchSummary,
	TeamStanding,
	TeamSummary,
} from '#lib/data/model.ts';

const normalize = (value: string) =>
	value.normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
/** Exact number first, prefixes next, then names; deterministic ordering within each group. */
export function searchTeams(
	teams: readonly TeamSummary[],
	query: string,
): TeamSummary[] {
	const term = normalize(query);
	if (!term) return [];
	const relevance = (team: TeamSummary) =>
		String(team.number) === term
			? 0
			: String(team.number).startsWith(term)
				? 1
				: normalize(team.name).includes(term)
					? 2
					: 3;
	return teams
		.filter((team) => relevance(team) < 3)
		.slice()
		.sort((a, b) => relevance(a) - relevance(b) || a.number - b.number);
}
export function leadingTeams(
	rows: readonly TeamStanding[],
	eventId: string,
): TeamStanding[] {
	return rows
		.filter((row) => row.eventId === eventId && row.rank !== null)
		.slice()
		.sort((a, b) => a.rank! - b.rank! || a.team.number - b.team.number)
		.slice(0, 4);
}
export function matchCards(
	status: MatchStatus | undefined,
	eventId: string,
): { match: MatchSummary; label: string; confirmed: boolean }[] {
	if (!status || status.eventId !== eventId) return [];
	const cards = [];
	if (status.now)
		cards.push({
			match: status.now,
			label:
				status.nowConfirmed === true ? 'Now playing' : 'Next scheduled match',
			confirmed: status.nowConfirmed === true,
		});
	if (
		status.team !== null &&
		status.next &&
		status.next.key !== status.now?.key
	)
		cards.push({
			match: status.next,
			label: `Up next for ${status.team}`,
			confirmed: false,
		});
	if (!status.now && !status.next && status.last)
		cards.push({ match: status.last, label: 'Last match', confirmed: false });
	return cards;
}
