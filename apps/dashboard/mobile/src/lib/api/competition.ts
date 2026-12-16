import { request } from './client';
import type { Event, Match, Team } from './types';
import { readMatchSchedule } from '../schedule-wire';
import { readTournamentRankings, readTournamentTeams } from '../../features/home/home-data';
import type { MetricRanks } from '../../features/competition/lookup-metrics';

const tournament = (key: string) => '/v1/manager/tournament/' + encodeURIComponent(key);
const analysis = '/v1/analysis/';
const analysisTournament = (key: string) => analysis + 'tournament/' + encodeURIComponent(key);
export const tournamentQuery = (event?: string) => event ? '?' + new URLSearchParams({ tournamentKey: event }) : '';
const search = (take: number, skip: number, filter: string) =>
  '?' + new URLSearchParams({ take: String(take), skip: String(skip), filter });

export const teamCatalog = (take: number, skip: number, filter: string, signal: AbortSignal) =>
  request<{ teams: Team[]; count: number }>('/v1/manager/teams' + search(take, skip, filter), { signal });
export const eventCatalog = (take: number, skip: number, filter: string, signal: AbortSignal) =>
  request<{ tournaments: Event[]; count: number }>('/v1/manager/tournaments' + search(take, skip, filter), { signal });
export const eventTeams = async (event: string, signal: AbortSignal) =>
  readTournamentTeams(await request<unknown>(tournament(event) + '/teams', { signal }));
export const eventRankings = async (event: string, signal: AbortSignal) =>
  readTournamentRankings(await request<unknown>(tournament(event) + '/rankedTeams', { signal }));
export const qualificationStandings = <T>(event: string, mode: 'average-score' | 'record', signal: AbortSignal) =>
  request<T[]>(analysisTournament(event) + '/' + mode, { signal });
export const metricRanks = (event: string, keys: string[], signal: AbortSignal) =>
  request<{ metrics: MetricRanks }>(analysisTournament(event) + '/metric-rankings?' + new URLSearchParams({ metrics: keys.join(',') }), { signal });
export const eventAlliances = (event: string, signal: AbortSignal) =>
  request<{ selectionTime?: string; alliances: { teams: number[]; backup: { in: number; out: number } | null; status?: 'winner' | 'finalist'; eliminatedIn?: string }[] }>(
    tournament(event) + '/alliances', { signal });
export const teamOverview = <T>(number: number, event: string | undefined, signal: AbortSignal) =>
  request<T>(analysis + 'overview/team/' + number + tournamentQuery(event), { signal });
export const teamCategories = (number: number, event: string | undefined, signal: AbortSignal) =>
  request<unknown>(analysis + 'category/team/' + number + tournamentQuery(event), { signal });
export const teamBreakdowns = (number: number, event: string | undefined, signal: AbortSignal) =>
  request<Record<string, Record<string, number | null>> | string>(analysis + 'breakdown/team/' + number + tournamentQuery(event), { signal });
export const teamNotes = <T = unknown>(number: number, event: string | undefined, signal: AbortSignal) =>
  request<T>(analysis + 'notes/team/' + number + tournamentQuery(event), { signal });
export const teamMetric = <T>(number: number, metric: string, event: string | undefined, signal: AbortSignal) =>
  request<T>(analysis + 'metric/' + encodeURIComponent(metric) + '/team/' + number + tournamentQuery(event), { signal });
export const teamBreakdown = <T>(number: number, kind: string, event: string | undefined, signal: AbortSignal) =>
  request<T[]>(analysis + 'breakdown/team/' + number + '/' + encodeURIComponent(kind) + tournamentQuery(event), { signal });
export const exportAnalysis = (format: 'reportcsv' | 'csvplain', query: URLSearchParams) =>
  request<string>(analysis + format + '?' + query);
export const matchPrediction = (query: string, signal: AbortSignal) =>
  request<unknown>(analysis + 'matchprediction?' + query, { signal });
export const allianceAnalysis = (query: string, signal: AbortSignal) =>
  request<unknown>(analysis + 'alliance?' + query, { signal });
export const qualificationForecast = (event: string, signal: AbortSignal) =>
  request<unknown>(analysis + 'qualrankingprediction' + tournamentQuery(event), { signal });

export async function schedule(event: string, signal?: AbortSignal): Promise<Match[]> {
  const rows = await request<unknown>(`/v1/manager/matches/${encodeURIComponent(event)}`, { signal });
  return readMatchSchedule(rows, event);
}
