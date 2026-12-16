import type { MatchScores } from '../home/home-matches';

export type AllianceTeam = {
  team: number;
  averagePoints: number | null;
  fuelScored: number | null;
  role: number | null;
};
export type AllianceAnalysis = {
  totalPoints: number | null;
  totalFuelOutputted: number | null;
  teams: AllianceTeam[];
};
export type Prediction = {
  redWinning: number | null;
  blueWinning: number | null;
  redAlliance: AllianceAnalysis;
  blueAlliance: AllianceAnalysis;
};

const allianceKeys = ['teamOne', 'teamTwo', 'teamThree'] as const;
const matchKeys = ['red1', 'red2', 'red3', 'blue1', 'blue2', 'blue3'] as const;
const isTeamNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const metric = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
const probability = (value: unknown) => typeof value === 'number' && value >= 0 && value <= 1 ? value : null;

export function predictionQuery(slots: readonly (number | null)[], allianceOnly: boolean) {
  const keys = allianceOnly ? allianceKeys : matchKeys;
  if (slots.length !== keys.length || !slots.every(isTeamNumber) || new Set(slots).size !== slots.length) return null;
  return new URLSearchParams(keys.map((key, i) => [key, String(slots[i])])).toString();
}

export function readAllianceAnalysis(value: unknown): AllianceAnalysis | undefined {
  if (!record(value) || 'error' in value) return;
  const totalPoints = metric(value.totalPoints);
  const totalFuelOutputted = metric(value.totalFuelOutputted);
  if (totalPoints === null && totalFuelOutputted === null && !Array.isArray(value.teams))
    return;
  const teams = new Map<number, AllianceTeam>();
  if (Array.isArray(value.teams)) for (const row of value.teams) {
    if (!record(row) || !isTeamNumber(row.team) || teams.has(row.team)) continue;
    teams.set(row.team, { team: row.team, averagePoints: metric(row.averagePoints), fuelScored: metric(row.fuelScored), role: metric(row.role) });
  }
  return { totalPoints, totalFuelOutputted, teams: [...teams.values()] };
}

export function readMatchPrediction(value: unknown): Prediction | undefined {
  if (!record(value) || 'error' in value) return;
  const redAlliance = readAllianceAnalysis(value.redAlliance);
  const blueAlliance = readAllianceAnalysis(value.blueAlliance);
  if (!redAlliance || !blueAlliance) return;
  return { redAlliance, blueAlliance, redWinning: probability(value.redWinning), blueWinning: probability(value.blueWinning) };
}

export function readPredictedScores(value: Prediction | undefined): MatchScores | undefined {
  const red = value?.redAlliance.totalPoints;
  const blue = value?.blueAlliance.totalPoints;
  return red != null && blue != null ? { red: Math.round(red), blue: Math.round(blue) } : undefined;
}
