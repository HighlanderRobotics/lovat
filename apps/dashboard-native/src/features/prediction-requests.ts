import { request } from '../lib/api';
import { createInFlight } from '../lib/in-flight';
import { readAllianceAnalysis, readMatchPrediction } from './prediction-data';

// Created per Dashboard user/team/role/event/source-rule generation. No result cache.
export function createPredictionRequests(scope: string) {
  const match = createInFlight(async (query, signal) =>
    readMatchPrediction(await request<unknown>('/v1/analysis/matchprediction?' + query, { signal })));
  const alliance = createInFlight(async (query, signal) =>
    readAllianceAnalysis(await request<unknown>('/v1/analysis/alliance?' + query, { signal })));
  return {
    key: (query: string | null) => query === null ? null : JSON.stringify([scope, query]),
    match: match.read,
    alliance: alliance.read,
    clear() { match.clear(); alliance.clear(); },
  };
}
export type PredictionRequests = ReturnType<typeof createPredictionRequests>;
