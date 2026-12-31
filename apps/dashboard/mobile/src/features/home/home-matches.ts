import type { Match } from '../../lib/api';

export type MatchScores = { red: number | null; blue: number | null };
type Card = { match: Match; label: string };

export function homeMatchCards(schedule: readonly Match[], team: number | undefined): Card[] {
  const matches = [...new Map(schedule.filter(match => !/_pm\d+$/i.test(match.key))
    .map(match => [match.key, match])).values()];
  const completed = matches.filter(match => match.phase === 'Completed');
  const last = completed.at(-1);
  const live = matches.filter(match => match.phase === 'In progress');
  const upcoming = matches.filter(match => match.phase === 'Upcoming');
  const nextOwn = team == null ? undefined : upcoming.find(match =>
    [...match.red, ...match.blue].some(slot => slot.number === team));
  const cards: Card[] = [];
  const add = (match: Match | undefined, label: string) => {
    if (cards.length < 2 && match && !cards.some(card => card.match.key === match.key)) cards.push({ match, label });
  };
  // Keep the live/next pair while a match is running; otherwise show last/next.
  // Before or after the tournament (or gaps in its schedule), fill the other
  // slot with a real, distinct match rather than a placeholder or a duplicate.
  if (live.length) {
    add(live[0], 'Live');
    add(upcoming[0], 'Next match');
    add(last, 'Last match');
  } else {
    add(last, 'Last match');
    add(upcoming[0], 'Next scheduled match');
  }
  add(nextOwn, 'Next for ' + team);
  for (const match of live) add(match, 'Live');
  for (const match of upcoming) add(match, 'Upcoming match');
  for (const match of [...completed].reverse()) add(match, match.key === last?.key ? 'Last match' : 'Previous match');
  return cards;
}

export function finishedTeamSchedule(schedule: readonly Match[], team: number | undefined) {
  if (team == null) return false;
  const own = schedule.filter(match => !/_pm\d+$/i.test(match.key) &&
    [...match.red, ...match.blue].some(slot => slot.number === team));
  return own.length > 0 && own.every(match => match.phase === 'Completed');
}

export function displayMatchScores(match: Pick<Match, 'phase' | 'scores'>, estimate?: MatchScores) {
  const red = match.scores?.red?.score ?? null;
  const blue = match.scores?.blue?.score ?? null;
  if (red != null || blue != null || match.phase === 'Completed' || !estimate) return { red, blue, predicted: false };
  return { ...estimate, predicted: true };
}
