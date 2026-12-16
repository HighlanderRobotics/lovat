import type { Match } from '../../lib/api';

export type ShiftRange = { startMatchOrdinalNumber: number; endMatchOrdinalNumber: number };

export function coverageGroups(matches: readonly Match[], shifts: readonly ShiftRange[] = []): Match[][] {
  const boundaries = new Set<number>();
  for (const shift of shifts) {
    boundaries.add(shift.startMatchOrdinalNumber);
    boundaries.add(shift.endMatchOrdinalNumber + 1);
  }
  const groups: Match[][] = [];
  let group: Match[] = [];
  for (const [index, match] of matches.entries()) {
    // Shift ranges use schedule ordinals, not displayed match numbers.
    if (!group.length || match.qualification !== matches[index - 1].qualification || boundaries.has(index + 1)) {
      group = [];
      groups.push(group);
    }
    group.push(match);
  }
  return groups;
}

export type CoverageItem =
  | { kind: 'heading'; key: string; title: string }
  | { kind: 'match'; key: string; match: Match; first: boolean; last: boolean };

export function coverageItems(matches: readonly Match[], shifts?: readonly ShiftRange[]): CoverageItem[] {
  return coverageGroups(matches, shifts).flatMap(group => {
    const first = group[0], last = group[group.length - 1];
    const heading: CoverageItem = { kind: 'heading', key: 'heading:' + first.key,
      title: (first.qualification ? 'Quals' : 'Eliminations') + ' ' + first.number + '–' + last.number };
    return [heading, ...group.map((match, index): CoverageItem => ({
      kind: 'match', key: match.key, match, first: index === 0, last: index === group.length - 1,
    }))];
  });
}
