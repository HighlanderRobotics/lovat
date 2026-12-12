import { request, type Match } from '../lib/api';
import { useLoad } from '../lib/load';
import { predictionQuery, readPredictedScores } from './home-matches';

export function useMatchPrediction(match: Match | undefined) {
  const params = match && match.phase !== 'Completed' && match.scores?.red?.score == null && match.scores?.blue?.score == null
    ? predictionQuery([...match.red, ...match.blue].map(slot => slot.number), false) : null;
  return useLoad(params && match!.key + '?' + params, async signal =>
    readPredictedScores(await request('/v1/analysis/matchprediction?' + params, { signal })));
}
