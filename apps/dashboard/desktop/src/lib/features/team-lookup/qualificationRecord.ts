import type { QualificationRanking } from '#lib/data/model.ts';

/** Only display a complete record from the API's scored qualification results. */
export function qualificationRecord(
	rows: readonly QualificationRanking[],
	team: number,
): string | null {
	const row = rows.find(({ teamNumber }) => teamNumber === team);
	// A null value means the API could not resolve all participating results.
	if (!row?.record || row.value == null || row.includedMatches <= 0)
		return null;
	const { wins, losses, ties } = row.record;
	if (
		![wins, losses, ties].every(
			(value) => Number.isSafeInteger(value) && value >= 0,
		) ||
		wins + losses + ties !== row.includedMatches
	)
		return null;
	return `${wins}-${losses}-${ties}`;
}
