import { request } from '../lib/api';
import { readAllianceAnalysis, readMatchPrediction } from './prediction-data';

export async function loadMatchPrediction(query: string, signal?: AbortSignal) {
  return readMatchPrediction(await request<unknown>('/v1/analysis/matchprediction?' + query, { signal }));
}

export async function loadAllianceAnalysis(query: string, signal?: AbortSignal) {
  return readAllianceAnalysis(await request<unknown>('/v1/analysis/alliance?' + query, { signal }));
}
