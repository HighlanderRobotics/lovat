/** Provider names can already contain a season prefix (including cached duplicate prefixes). */
export function dedupeTournamentYear(name: string): string {
	return name.trim().replace(/^(\d{4})(?:\s+\1)+(?=\s|$)/, '$1');
}
export function formatTournamentLabel(
	name: string,
	season?: number,
	currentYear = new Date().getFullYear(),
) {
	const label = dedupeTournamentYear(name);
	if (
		season == null ||
		season === currentYear ||
		label === String(season) ||
		label.startsWith(season + ' ')
	)
		return label;
	return `${season} ${label}`.trim();
}
