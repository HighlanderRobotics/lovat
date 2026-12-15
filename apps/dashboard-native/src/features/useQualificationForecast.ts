import { request } from '../lib/api';
import { useLoad } from '../lib/load';
import { readQualificationForecast } from './qualification-forecast';

export function useQualificationForecast(event?: string) {
  return useLoad(event ?? null, async signal => {
    const query = new URLSearchParams({ tournamentKey: event! });
    return readQualificationForecast(await request<unknown>('/v1/analysis/qualrankingprediction?' + query, { signal }), event!);
  });
}
