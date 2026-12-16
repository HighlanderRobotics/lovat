export type ForecastTeam = {
  teamNumber: number;
  rank: number;
  rankingPoints: number | null;
  matchesPlayed: number | null;
  wins: number | null;
  losses: number | null;
  ties: number | null;
};

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
const points = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

export function readQualificationForecast(value: unknown, event: string): ForecastTeam[] {
  if (value === 'not enough data' || (record(value) && value.error === 'not enough data')) return [];
  if (!Array.isArray(value) && (!record(value) || value.tournamentKey !== event || !Array.isArray(value.rankings))) {
    throw new Error('The tournament forecast is unavailable. Try again.');
  }
  const rows: unknown[] = Array.isArray(value) ? value : value.rankings as unknown[];
  const teams = new Set<number>();
  const parsed: ForecastTeam[] = [];
  for (const row of rows) {
    if (!record(row)) continue;
    const teamNumber = count(row.teamNumber);
    if (!teamNumber || teams.has(teamNumber)) continue;
    teams.add(teamNumber);
    // Preserve the server's ranking-point, average-score and high-score tiebreaks.
    parsed.push({
      teamNumber, rank: parsed.length + 1, rankingPoints: points(row.rankingPoints), matchesPlayed: count(row.matchesPlayed),
      wins: count(row.wins), losses: count(row.losses), ties: count(row.ties),
    });
  }
  return parsed;
}
