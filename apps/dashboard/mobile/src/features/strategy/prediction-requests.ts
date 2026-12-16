import * as competition from '../../lib/api/competition';
import { createInFlight } from '../../lib/data/in-flight';
import { readAllianceAnalysis, readMatchPrediction } from './prediction-data';

// Created per Dashboard user/team/role/event/source-rule generation. No result cache.
export function createPredictionRequests(scope: string) {
  const match = createInFlight(async (query, signal) =>
    readMatchPrediction(await competition.matchPrediction(query, signal)));
  const alliance = createInFlight(async (query, signal) =>
    readAllianceAnalysis(await competition.allianceAnalysis(query, signal)));
  return {
    key: (query: string | null) => query === null ? null : JSON.stringify([scope, query]),
    match: match.read,
    alliance: alliance.read,
    clear() { match.clear(); alliance.clear(); },
  };
}
export type PredictionRequests = ReturnType<typeof createPredictionRequests>;
