import AsyncStorage from '@react-native-async-storage/async-storage';
import { request } from '../lib/api';
import { rankedTeams, type LocalPicklist, type ScoredTeam, type Weights } from './picklist-model';

const storageKey = (id: string) => 'lovat.dashboard.picklists:' + id;

export async function localPicklists(profileId: string): Promise<LocalPicklist[]> {
  const value = await AsyncStorage.getItem(storageKey(profileId));
  return value ? JSON.parse(value) : [];
}

let pending: Promise<unknown> = Promise.resolve();
export async function saveLocalPicklist(profileId: string, uuid: string, next?: LocalPicklist) {
  const update = pending.catch(() => undefined).then(async () => {
    const rows = await localPicklists(profileId);
    const previous = rows.findIndex(list => list.uuid === uuid);
    if (previous < 0 && next) rows.unshift(next);
    else if (previous >= 0 && next) rows[previous] = next;
    else if (previous >= 0) rows.splice(previous, 1);
    await AsyncStorage.setItem(storageKey(profileId), JSON.stringify(rows));
  });
  pending = update;
  return update;
}

export function scoreQuery(event: string, weights: Weights, flags: string[]) {
  return new URLSearchParams({
    tournamentKey: event,
    flags: JSON.stringify(flags),
    ...Object.fromEntries(Object.entries(weights).map(([field, weight]) => [field, String(weight)])),
  }).toString();
}

export async function scorePicklist(query: string, signal?: AbortSignal) {
  const result = await request<{ teams: ScoredTeam[] }>('/v1/analysis/picklist?' + query, { signal });
  return rankedTeams(result.teams);
}
