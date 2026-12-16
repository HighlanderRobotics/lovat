import { request } from './client';
import type { Scout } from './types';

const manager = '/v1/manager/';
const analysis = '/v1/analysis/';
const shifts = (event: string) => manager + 'tournament/' + encodeURIComponent(event) + '/scoutershifts';
const shift = (id: string) => manager + 'scoutershifts/' + encodeURIComponent(id);
const report = (id: string) => manager + 'scoutreports/' + encodeURIComponent(id);

export const scouters = (archived: boolean, signal?: AbortSignal) =>
  request<Scout[]>(manager + 'scoutershift/scouters?archived=' + archived, { signal });
export const directory = (archived: boolean, event: string | undefined, signal: AbortSignal) =>
  request<{ scouterUuid: string; scouterName: string; matchesScouted: number; missedMatches: number }[]>(
    manager + 'scouterspage?' + new URLSearchParams({ archived: String(archived), ...(event ? { tournamentKey: event } : {}) }), { signal });
export const addScouter = (name: string) => request(manager + 'scouterdashboard', { method: 'POST', body: { name } });
export const archiveScouter = (id: string, archived: boolean) =>
  request(manager + (archived ? 'unarchive' : 'archive') + '/uuid/' + encodeURIComponent(id), { method: 'POST' });
export const renameScouter = (scouterUuid: string, newName: string) =>
  request(manager + 'scoutername', { method: 'PUT', body: { scouterUuid, newName } });
export const scouterReports = <T>(query: string, signal: AbortSignal) =>
  request<T[]>(manager + 'scouterreports?' + query, { signal });
export const listShifts = <T>(event: string, signal: AbortSignal) =>
  request<{ hash: string; data: T[] }>(shifts(event), { signal });
export const deleteShift = (id: string) => request(shift(id), { method: 'DELETE' });
export const saveShift = (event: string, id: string | undefined, body: {
  startMatchOrdinalNumber: number; endMatchOrdinalNumber: number;
} & Record<string, number | string[]>) =>
  request(id ? shift(id) : shifts(event), { method: 'POST', body });
export const uploadReport = (body: unknown) => request(manager + 'dashboard/scoutreport', { method: 'POST', body });
export const reportMetrics = (id: string, signal: AbortSignal) =>
  request<unknown>(analysis + 'metrics/scoutreport/' + encodeURIComponent(id), { signal });
export const rawReport = (id: string, signal: AbortSignal) => request<unknown>(report(id), { signal });
export const reportFlag = (id: string, signal: AbortSignal) => request<{ flagged: boolean }>(report(id) + '/flag', { signal });
export const flagReport = (id: string, flag: boolean) => request<{ flagged?: boolean }>(
  manager + 'scoutreports/setflag/' + encodeURIComponent(id) + '?flag=' + flag, { method: 'POST' });
export const reportTimeline = (id: string, signal: AbortSignal) =>
  request<unknown>(analysis + 'timeline/scoutreport/' + encodeURIComponent(id), { signal });
export const matchReports = <T>(key: string, signal: AbortSignal) =>
  request<T[]>(analysis + 'scoutreports/match/' + encodeURIComponent(key), { signal });
