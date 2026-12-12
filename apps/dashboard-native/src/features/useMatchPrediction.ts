import { request, type Match } from '../lib/api';
import { useLoad } from '../lib/load';
import { predictionQuery, readPredictedScores, type MatchScores } from './home-matches';

import { knownOfficialScore } from './match-detail-scoreboard';

type PredictedTeam = { team: number; fuelScored?: number | null; role?: number | null };
type EstimateResponse = { redWinning?: number | null; redAlliance?: { totalPoints?: number | null; teams?: PredictedTeam[] };
  blueAlliance?: { totalPoints?: number | null; teams?: PredictedTeam[] } };
export type MatchEstimate = MatchScores & { redChance?: number; teams: Record<'red' | 'blue', PredictedTeam[]> };

export function useMatchPrediction(match: Match | undefined) {
  const params = match && match.phase !== 'Completed' && knownOfficialScore(match.scores?.red?.score) == null && knownOfficialScore(match.scores?.blue?.score) == null
    ? predictionQuery([...match.red, ...match.blue].map(slot => slot.number), false) : null;
  return useLoad<MatchEstimate | undefined>(params && match!.key + '?' + params, async signal => {
    const value = await request<EstimateResponse>('/v1/analysis/matchprediction?' + params, { signal });
    const scores = readPredictedScores(value);
    if (!scores) return;
    const chance = value.redWinning;
    return { ...scores, redChance: typeof chance === 'number' && chance >= 0 && chance <= 1 ? chance : undefined,
      teams: { red: Array.isArray(value.redAlliance?.teams) ? value.redAlliance.teams : [],
        blue: Array.isArray(value.blueAlliance?.teams) ? value.blueAlliance.teams : [] } };
  });
}
