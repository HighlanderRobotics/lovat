import type { Match } from '../../lib/api';
import type { AllianceStation, AllianceState, PartnerShift } from '../../lib/api/scouting-alliance';

export type PartnerScout = { teamNumber: number; name: string };
export type PartnerStations = Partial<Record<AllianceStation, PartnerScout[]>>;

const lastQualification = (matches: readonly Match[]) =>
  matches.reduce((max, match) => match.qualification ? Math.max(max, match.number) : max, 0);
const ordinalFor = (match: Match, maxQual: number) => match.qualification ? match.number : maxQual + match.number;

export function partnerAssignments(matches: readonly Match[], shifts: readonly PartnerShift[]) {
  const maxQual = lastQualification(matches);
  const result = new Map<string, PartnerStations>();
  const stations = ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'] as const;
  for (const match of matches) {
    const ordinal = ordinalFor(match, maxQual);
    const active = shifts.filter(shift => shift.startOrdinal <= ordinal && shift.endOrdinal >= ordinal);
    if (!active.length) continue;
    const row: PartnerStations = {};
    for (const station of stations) {
      const people = active.flatMap(shift => shift.slots[station]?.map(name => ({ teamNumber: shift.teamNumber, name })) ?? []);
      if (people.length) row[station] = people;
    }
    result.set(match.key, row);
  }
  return result;
}

export function allianceCoverage(matches: readonly Match[], coverage: AllianceState['coverage']) {
  const maxQual = lastQualification(matches);
  const ordinals = new Map(coverage.map(row => [row.ordinal, row.stations]));
  return new Map(matches.flatMap(match => {
    const stations = ordinals.get(ordinalFor(match, maxQual));
    return stations ? [[match.key, stations] as const] : [];
  }));
}
