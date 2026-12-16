export const weightFields = {
  totalPoints: 'Total Points',
  autoPoints: 'Auto Points',
  teleopPoints: 'Teleop Points',
  driverAbility: 'Driver Ability',
  climbResult: 'Endgame Result',
  autoClimb: 'Auto Climb',
  defenseEffectiveness: 'Defense Effectiveness',
  totalFuelFed: 'Feeds',
  totalFuelThroughput: 'Total Throughput',
  campingDefenseTime: 'Camping Defense Time',
  contactDefenseTime: 'Contact Defense Time',
  totalDefensiveTime: 'Defense Time',
  feedingRate: 'Feeding Rate',
  scoringRate: 'Scoring Rate',
  estimatedSuccessfulFuelRate: 'Estimated Successful Fuel Rate',
  estimatedTotalFuelScored: 'Estimated Total Fuel Scored',
};
export type Weights = Record<keyof typeof weightFields, number>;
export type PicklistKind = 'manual' | 'weighted' | 'local';
export type Contribution = { type: string; result: number | null };
export type ScoredTeam = {
  team: number;
  result: number | null;
  breakdown?: Contribution[];
  unweighted?: Contribution[];
  flags?: Contribution[];
};
export type LocalPicklist = {
  uuid: string;
  name: string;
  weights: Weights;
  flags?: string[];
  snapshot: ScoredTeam[];
  manualOrder?: number[];
  tournamentKey?: string;
  updatedAt: string;
};

export function readWeights(source: Record<string, unknown> | undefined) {
  return Object.fromEntries(Object.keys(weightFields).map(key => {
    const value = source?.[key];
    return [key, typeof value === 'number' && Number.isFinite(value) ? value : source ? 0 : 3];
  })) as Weights;
}

export const hasWeights = (weights: Weights) => Object.values(weights).some(weight => weight !== 0);

export function rankedTeams(rows: ScoredTeam[]) {
  const score = (row: ScoredTeam) => row.result != null && Number.isFinite(row.result) ? row.result : -Infinity;
  return rows.slice().sort((a, b) => score(b) - score(a) || a.team - b.team);
}

export function moveTeam(order: number[], source: number, position: number) {
  const from = order.indexOf(source);
  if (from < 0 || position < 0 || position >= order.length || from === position) return order;
  const next = order.slice();
  next.splice(from, 1);
  next.splice(position, 0, source);
  return next;
}

export function sameTeamOrder(first: readonly number[], second: readonly number[]) {
  return first === second || (first.length === second.length && first.every((number, index) => number === second[index]));
}

export function moveTeamDraft(draft: number[] | undefined, baseline: number[], source: number, position: number) {
  const current = draft ?? baseline;
  const next = moveTeam(current, source, position);
  if (next === current) return draft;
  return sameTeamOrder(next, baseline) ? undefined : next;
}

export function visiblePicklistRows(order: readonly number[], filter: string | undefined, teamName: (number: number) => string) {
  const query = filter?.trim().toLowerCase();
  const rows: { number: number; index: number }[] = [];
  order.forEach((number, index) => {
    if (!query || (number + ' ' + teamName(number)).toLowerCase().includes(query)) rows.push({ number, index });
  });
  return rows;
}

export function snapshotPicklist(list: LocalPicklist, scores: ScoredTeam[], order?: number[]) {
  const byTeam = new Map(scores.map(row => [row.team, row]));
  return { ...list, updatedAt: new Date().toISOString(),
    snapshot: order ? order.flatMap(team => byTeam.get(team) ?? []) : rankedTeams(scores),
    manualOrder: order };
}

export function picklistCsv(order: number[], scores: ScoredTeam[], teamName: (number: number) => string) {
  const rows = new Map(scores.map(row => [row.team, row]));
  const keys = [...new Set(scores.flatMap(row => (row.breakdown ?? []).map(value => value.type)))];
  const records = order.map((team, index) => {
    const result = rows.get(team);
    return [index + 1, team, teamName(team), result?.result ?? '', ...keys.map(key => result?.breakdown?.find(value => value.type === key)?.result ?? '')];
  });
  const escape = (value: string | number) => {
    let plain = String(value);
    if (typeof value === 'string' && /^[\s]*[=+@-]/.test(plain)) plain = "'" + plain;
    return /[",\r\n]/.test(plain) ? '"' + plain.replaceAll('"', '""') + '"' : plain;
  };
  return [['Rank', 'Team', 'Name', 'Score', ...keys], ...records].map(row => row.map(escape).join(',')).join('\r\n');
}
