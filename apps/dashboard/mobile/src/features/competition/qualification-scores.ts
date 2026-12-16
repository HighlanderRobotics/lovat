import type { Match } from '../../lib/api.ts';

export type QualificationRecordRow = {
  teamNumber: number; value: number | null; includedMatches?: number;
  record: { wins: number; losses: number; ties: number } | null;
};

/** Missing or incomplete official results are not a 0-0-0 record. */
export function qualificationRecord(row?: QualificationRecordRow) {
  if (!row?.record || typeof row.value !== 'number' || !Number.isFinite(row.value) ||
      row.includedMatches == null || row.includedMatches <= 0) return null;
  const { wins, losses, ties } = row.record;
  if (![wins, losses, ties].every(value => Number.isSafeInteger(value) && value >= 0) ||
      wins + losses + ties !== row.includedMatches) return null;
  return [wins, losses, ties].join('-');
}

export function qualificationScores(matches: readonly Match[], team: number) {
  return matches.flatMap(match => {
    if (!match.qualification || match.phase !== 'Completed') return [];
    const red = match.red.some(slot => slot.number === team);
    const blue = match.blue.some(slot => slot.number === team);
    const redScore = match.scores?.red?.score;
    const blueScore = match.scores?.blue?.score;
    if (red === blue || redScore == null || blueScore == null ||
        ![redScore, blueScore].every(score => Number.isFinite(score) && score >= 0)) return [];
    return [{ key: match.key, number: match.number, label: match.label,
      alliance: red ? redScore : blueScore, opponent: red ? blueScore : redScore }];
  }).sort((a, b) => a.number - b.number || a.key.localeCompare(b.key));
}

export function chartIndex(fraction: number, first: number, last: number, count: number) {
  if (count <= 1 || last <= first || !Number.isFinite(fraction)) return 0;
  return Math.max(0, Math.min(count - 1, Math.round((fraction - first) / (last - first) * (count - 1))));
}
