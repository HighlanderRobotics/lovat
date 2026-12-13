import type { Match } from '../lib/api';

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
