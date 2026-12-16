import * as competition from '../../lib/api/competition';
import { useLoad } from '../../lib/data/load';
import { readQualificationForecast } from './qualification-forecast';

export function useQualificationForecast(event?: string) {
  return useLoad(event ?? null, async signal => {
    return readQualificationForecast(await competition.qualificationForecast(event!, signal), event!);
  });
}
