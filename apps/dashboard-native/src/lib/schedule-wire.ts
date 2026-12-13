import type { Match, Slot } from './api';

const badSchedule = () => new Error('Could not load the match schedule. Try again.');

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
const integer = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value);

function slot(value: unknown): Slot {
  if (!record(value) || !integer(value.number) || !Array.isArray(value.scouters) || !integer(value.externalReports)) throw badSchedule();
  const scouters = value.scouters.map((scouter: unknown) => {
    if (!record(scouter) || typeof scouter.name !== 'string' || typeof scouter.scouted !== 'boolean') throw badSchedule();
    return { name: scouter.name, scouted: scouter.scouted };
  });
  return { number: value.number, scouters, externalReports: value.externalReports };
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function score(value: Record<string, unknown>): NonNullable<Match['scores']>['red'] {
  return { score: numberOrNull(value.score),
    rankingBonuses: Array.isArray(value.rankingBonuses) && value.rankingBonuses.every(item => typeof item === 'boolean') ? value.rankingBonuses : undefined,
    fouls: numberOrNull(value.fouls) ?? undefined,
    autoClimb: numberOrNull(value.autoClimb) ?? undefined,
    climb: numberOrNull(value.climb) ?? undefined };
}

export function readMatchSchedule(data: unknown, event: string): Match[] {
  if (!Array.isArray(data)) throw badSchedule();
  return data.flatMap(row => {
    // The server indexes this array by match ordinal. Gaps arrive as JSON null.
    // Practice rows have a teams list, not the six official alliance stations.
    if (row === null || (record(row) && row.matchType === 2)) return [];
    if (!record(row) || !integer(row.matchNumber) || (row.matchType !== 0 && row.matchType !== 1)
      || typeof row.finished !== 'boolean' || typeof row.scouted !== 'boolean') throw badSchedule();
    const qual = row.matchType === 0;
    const red = record(row.scores) && record(row.scores.red) ? score(row.scores.red) : undefined;
    const blue = record(row.scores) && record(row.scores.blue) ? score(row.scores.blue) : undefined;
    const scores = red || blue ? { red: red ?? { score: null }, blue: blue ?? { score: null } } : undefined;
    return [{ key: event + (qual ? '_qm' : '_em') + row.matchNumber,
      label: (qual ? 'Qualification ' : 'Elimination ') + row.matchNumber, number: row.matchNumber,
      qualification: qual, phase: row.finished ? 'Completed' : 'Upcoming', scouted: row.scouted,
      red: [slot(row.team1), slot(row.team2), slot(row.team3)], blue: [slot(row.team4), slot(row.team5), slot(row.team6)],
      scores } satisfies Match];
  });
}
