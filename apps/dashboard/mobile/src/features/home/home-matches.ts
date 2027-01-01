import type { Match } from '../../lib/api';

export type MatchScores = { red: number | null; blue: number | null };
type Card = { match: Match; label: string };

export function homeMatchCards(schedule: readonly Match[], team: number | undefined): Card[] {
  const matches = [...new Map(schedule.filter(match => !/_pm\d+$/i.test(match.key))
    .map(match => [match.key, match])).values()];
  // The schedule is already in event ordinal order. Keep two distinct real
  // matches, prioritizing upcoming play for the user's registered team.
  const completed = matches.filter(match => match.phase === 'Completed');
  const live = matches.filter(match => match.phase === 'In progress');
  const upcoming = matches.filter(match => match.phase === 'Upcoming');
  const last = completed.at(-1);
  const cards: Card[] = [];
  const add = (match: Match | undefined, label: string) => {
    if (cards.length < 2 && match && !cards.some(card => card.match.key === match.key)) cards.push({ match, label });
  };
  if (!live.length && !upcoming.length) {
    // Completed event: the two most recent matches, oldest first.
    for (const match of completed.slice(-2)) add(match, match === last ? 'Last match' : 'Previous match');
    return cards;
  }
  if (!completed.length && !live.length) {
    // Before play starts, the first two matches in schedule order.
    for (const match of upcoming.slice(0, 2)) add(match, match === upcoming[0] ? 'Next scheduled match' : 'Upcoming match');
    return cards;
  }

  const next = upcoming[0];
  add(next, 'Next scheduled match');
  const nextOwn = team == null ? undefined : upcoming.find(match =>
    match.key !== next?.key && [...match.red, ...match.blue].some(slot => slot.number === team));
  add(nextOwn, 'Next for ' + team);
  // If there is no separate upcoming team match, show the most recent result.
  // At the very end of live play, keep the running match visible as well.
  if (!next) add(live[0], 'Live');
  add(last, 'Previous match');
  for (const match of live) add(match, 'Live');
  for (const match of upcoming) add(match, 'Upcoming match');
  for (const match of [...completed].reverse()) add(match, 'Previous match');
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
