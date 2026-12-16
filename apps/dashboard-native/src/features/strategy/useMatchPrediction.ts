import type { Match } from '../../lib/api';
import { useLoad } from '../../lib/data/load';
import type { MatchScores } from '../home/home-matches';
import { predictionQuery, readPredictedScores, type AllianceTeam } from './prediction-data';
import { useDashboard } from '../../lib/navigation/navigation';
import { knownOfficialScore } from '../competition/match-detail-scoreboard';

export type MatchEstimate = MatchScores & { redChance?: number; teams: Record<'red' | 'blue', AllianceTeam[]> };

export function useMatchPrediction(match: Match | undefined) {
  const { predictionRequests } = useDashboard();
  const params = match && match.phase !== 'Completed' && knownOfficialScore(match.scores?.red?.score) == null && knownOfficialScore(match.scores?.blue?.score) == null
    ? predictionQuery([...match.red, ...match.blue].map(slot => slot.number), false) : null;
  return useLoad<MatchEstimate | undefined>(predictionRequests.key(params), async signal => {
    if (!params) return;
    const value = await predictionRequests.match(params, signal);
    const scores = readPredictedScores(value);
    if (!scores || !value) return;
    return { ...scores, redChance: value.redWinning ?? undefined, teams: { red: value.redAlliance.teams, blue: value.blueAlliance.teams } };
  });
}
