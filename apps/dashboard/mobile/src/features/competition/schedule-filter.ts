import type { Match } from '../../lib/api';
import { includesScheduleMatch, type ScheduleFilter } from './match-level.ts';

export function matchHasTeam(match: Match, number: number) {
  return match.red.some(slot => slot.number === number) || match.blue.some(slot => slot.number === number);
}

export function abbreviatedMatchLabel(match: Pick<Match, 'qualification' | 'number' | 'label'>) {
  return match.qualification ? 'Q' + match.number : match.label;
}

export function filterSchedule(matches: readonly Match[], level: ScheduleFilter, search: string, team?: number) {
  const query = search.trim().toLowerCase();
  const matchesNumber = (slot: Match['red'][number]) => String(slot.number).includes(query);
  return matches.filter(match => {
    if (!includesScheduleMatch(level, match.key) || (team != null && !matchHasTeam(match, team))) return false;
    if (!query || match.label.toLowerCase().includes(query) || abbreviatedMatchLabel(match).toLowerCase().includes(query)) return true;
    return match.red.some(matchesNumber) || match.blue.some(matchesNumber);
  });
}
