type Metric = { id: string; label: string; unit?: string };
type Category = { label: string; metrics: Metric[] };
export type MetricValue = Metric & { value: number };
export type MetricGroup = { label: string; items: MetricValue[] };
export type MetricStanding = { team: number; rank: number; value: number; name?: string };
export type MetricRanks = Record<string, MetricStanding[]>;

const seasonCategories: Record<string, Category[]> = {
  '2026': [
    { label: 'Scoring', metrics: [{ id: 'totalPoints', label: 'Total' }, { id: 'autoPoints', label: 'Auto' }, { id: 'teleopPoints', label: 'Teleop' }] },
    { label: 'Hub', metrics: [{ id: 'fuelPerSecond', label: 'Scoring Rate', unit: ' bps' }, { id: 'accuracy', label: 'Accuracy', unit: '%' },
      { id: 'volleysPerMatch', label: 'Volleys/Match' }] },
    { label: 'Feeding', metrics: [{ id: 'timeFeeding', label: 'Time Feeding', unit: ' s' }, { id: 'feedingRate', label: 'Feed Rate', unit: ' bps' },
      { id: 'feedsPerMatch', label: 'Feeds/Match' }] },
    { label: 'Driving and Defense', metrics: [{ id: 'contactDefenseTime', label: 'Contact Defense Time', unit: ' s' },
      { id: 'driverAbility', label: 'Driver Ability', unit: '/5' }, { id: 'totalDefenseTime', label: 'Total Defense Time', unit: ' s' },
      { id: 'campingDefenseTime', label: 'Camping Defense Time', unit: ' s' }, { id: 'defenseEffectiveness', label: 'Defense Effectiveness', unit: '/5' }] },
    { label: 'Climb', metrics: [{ id: 'l1StartTime', label: 'L1 Time', unit: ' s left' }, { id: 'l2StartTime', label: 'L2 Time', unit: ' s left' },
      { id: 'l3StartTime', label: 'L3 Time', unit: ' s left' }, { id: 'autoClimbStartTime', label: 'Auto Time', unit: ' s left' }] },
    { label: 'Other', metrics: [{ id: 'totalFuelOutputted', label: 'Total Fuel Throughput' }, { id: 'outpostIntakes', label: 'Outpost Intakes' }] },
  ],
};

export function humanLabel(key: string) {
  return key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ').replace(/^./, char => char.toUpperCase());
}

function numericValues(value: unknown) {
  const values = new Map<string, number>();
  if (typeof value === 'object' && value && !Array.isArray(value)) {
    for (const [key, metric] of Object.entries(value)) {
      if (typeof metric === 'number' && Number.isFinite(metric)) values.set(key, metric);
    }
  }
  return values;
}

export function lookupMetricGroups(data: unknown, season: string, team: number, ranks?: MetricRanks): MetricGroup[] {
  if (typeof data !== 'object' || !data || Array.isArray(data)) return [];
  const rest = numericValues(data);
  rest.delete("noShows");
  const nested = Object.entries(data).flatMap(([category, value]) => {
    const values = numericValues(value);
    if (!values.size) return [];
    for (const [key, result] of values) if (!rest.has(key)) rest.set(key, result);
    return [{ category, keys: [...values.keys()] }];
  });
  const groups: MetricGroup[] = [];
  const collect = (label: string, metrics: Metric[]) => {
    const items = metrics.flatMap(metric => {
      const value = rest.get(metric.id);
      rest.delete(metric.id);
      const selected = ranks?.[metric.id];
      const ranked = selected?.find(row => row.team === team);
      // The legacy metric payload substitutes zero for missing samples. When
      // the ranked data is available, it distinguishes missing from real zero.
      if (value === undefined || (selected && !ranked)) return [];
      return [{ ...metric, value: ranked?.value ?? value }];
    });
    if (items.length) groups.push({ label, items });
  };
  for (const group of seasonCategories[season] ?? []) collect(group.label, group.metrics);
  for (const { category, keys } of nested) collect(humanLabel(category), keys.map(id => ({ id, label: humanLabel(id) })));
  collect('More metrics', [...rest.keys()].map(id => ({ id, label: humanLabel(id) })));
  return groups;
}

const breakdownNames: Record<string, string> = {
  robotRole: 'Roles', robotRoles: 'Roles', fieldTraversal: 'Traversal', climbResult: 'Climb Result', beached: 'Beaching',
  scoresWhileMoving: 'Scores While Moving', intakeType: 'Intake Type',
  disrupts: 'Disrupts Fuel in Auto', feederType: 'Feeder Type',
};
export function breakdownName(key: string) { return breakdownNames[key] ?? humanLabel(key); }
export function segmentName(key: string) {
  if (key === 'TRUE' || key === 'FALSE') return key === 'TRUE' ? 'Yes' : 'No';
  return /^[A-Z0-9_]+$/.test(key) && !/^L[1-3]$/.test(key) ? humanLabel(key.toLowerCase()) : humanLabel(key);
}

export function breakdownSegments(values: Record<string, number | null>) {
  const rows = Object.entries(values).filter((row): row is [string, number] => row[1] != null && Number.isFinite(row[1]) && row[1] > 0);
  const total = rows.reduce((sum, [, count]) => sum + count, 0);
  return rows.map(([id, count]) => ({ id, label: segmentName(id), percent: count * 100 / total }));
}
