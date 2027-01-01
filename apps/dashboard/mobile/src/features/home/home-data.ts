import type { Event, Ranking, Team } from '../../lib/api';

export type DashboardPreferences = { event: Event | null; favorites: number[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const teamNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

export function readDashboardPreferences(raw: string | null): DashboardPreferences {
  let data: unknown;
  try { data = raw === null ? undefined : JSON.parse(raw); } catch { /* Recover from outdated or corrupt local storage. */ }
  const row = isRecord(data) ? data : {};
  const event = row.event;
  return {
    event: isRecord(event) && typeof event.key === 'string' && /^[a-z0-9]+$/i.test(event.key) && typeof event.name === 'string'
      ? { key: event.key, name: event.name, location: typeof event.location === 'string' ? event.location : undefined,
        date: typeof event.date === 'string' ? event.date : undefined } : null,
    favorites: Array.isArray(row.favorites) ? [...new Set(row.favorites.filter(teamNumber))] : [],
  };
}

const readTeam = (row: unknown): Team | undefined => isRecord(row) && teamNumber(row.number)
  ? { number: row.number, name: typeof row.name === 'string' ? row.name : '',
    avatar: typeof row.avatar === 'string' ? row.avatar : undefined,
    ...(typeof row.robotBuildId === 'string' && typeof row.displayNumber === 'string' ? { robotBuildId: row.robotBuildId, displayNumber: row.displayNumber, parentTeamNumber: teamNumber(row.parentTeamNumber) ? row.parentTeamNumber : undefined } : {}) } : undefined;

export function readTournamentTeams(data: unknown): Team[] {
  if (!Array.isArray(data)) throw new Error('Could not load teams. Try again.');
  return data.flatMap(row => { const team = readTeam(row); return team ? [team] : []; });
}

const finiteOrNull = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
export function readTournamentRankings(data: unknown): Ranking[] {
  if (!Array.isArray(data)) throw new Error('Could not load rankings. Try again.');
  return data.flatMap(row => {
    if (!isRecord(row)) return [];
    const team = readTeam(row);
    if (!team) return [];
    return [{ ...team, rank: finiteOrNull(row.rank), rankingPoints: finiteOrNull(row.rankingPoints), matchesPlayed: finiteOrNull(row.matchesPlayed) }];
  });
}
