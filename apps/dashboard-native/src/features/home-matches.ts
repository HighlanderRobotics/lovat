import type { Match } from '../lib/api';

export type MatchScores = { red: number | null; blue: number | null };
type Card = { match: Match; label: string };

export function homeMatchCards(schedule: readonly Match[], team: number | undefined): Card[] {
  const matches = schedule.filter(match => !/_pm\d+$/i.test(match.key));
  const last = matches.filter(match => match.phase === 'Completed').at(-1);
  const live = matches.find(match => match.phase === 'In progress');
  const upcoming = matches.filter(match => match.phase === 'Upcoming');
  const next = upcoming[0];
  const nextOwn = team == null ? undefined : upcoming.find(match =>
    [...match.red, ...match.blue].some(slot => slot.number === team));
  const unique = new Map<string, Card>();
  const add = (match: Match | undefined, label: string) => {
    if (match && !unique.has(match.key)) unique.set(match.key, { match, label });
  };
  add(last, 'Last match');
  add(live, 'Live');
  add(next, live ? 'Next match' : 'Next scheduled match');
  add(nextOwn, 'Next for ' + team);
  return [...unique.values()];
}

export function finishedTeamSchedule(schedule: readonly Match[], team: number | undefined) {
  if (team == null) return false;
  const own = schedule.filter(match => !/_pm\d+$/i.test(match.key) &&
    [...match.red, ...match.blue].some(slot => slot.number === team));
  return own.length > 0 && own.every(match => match.phase === 'Completed');
}

export function predictionQuery(slots: readonly (number | null)[], allianceOnly: boolean) {
  if (slots.length !== (allianceOnly ? 3 : 6) || !slots.every(number => number != null && Number.isSafeInteger(number) && number > 0)
    || new Set(slots).size !== slots.length) return null;
  return new URLSearchParams(Object.fromEntries(slots.map((number, index) => [
    allianceOnly ? 'team' + (index + 1) : (index < 3 ? 'red' : 'blue') + (index % 3 + 1), String(number),
  ]))).toString();
}

export function readPredictedScores(data: {
  redAlliance?: { totalPoints?: number | null }; blueAlliance?: { totalPoints?: number | null };
}): MatchScores | undefined {
  const score = (value?: number | null) => value != null && Number.isFinite(value) ? Math.round(value) : null;
  const red = score(data.redAlliance?.totalPoints);
  const blue = score(data.blueAlliance?.totalPoints);
  return red == null || blue == null ? undefined : { red, blue };
}

export function displayMatchScores(match: Pick<Match, 'phase' | 'scores'>, estimate?: MatchScores) {
  const red = match.scores?.red?.score ?? null;
  const blue = match.scores?.blue?.score ?? null;
  if (red != null || blue != null || match.phase === 'Completed' || !estimate) return { red, blue, predicted: false };
  return { ...estimate, predicted: true };
}
