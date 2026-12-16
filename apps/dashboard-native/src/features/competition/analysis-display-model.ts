import type { QualificationRecordRow } from '../qualification-scores';

export const metricTitle = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ').replace(/^./, char => char.toUpperCase());
export const shortMatchLabel = (key: string) => key.split('_')[1]?.toUpperCase() ?? key;
export const tournamentQuery = (event: string | undefined) => event ? '?' + new URLSearchParams({ tournamentKey: event }) : '';

export type Qualified = QualificationRecordRow & { rank: number | null };
export type ReportSummary = { uuid: string; scouter?: { name?: string; sourceTeamNumber?: number }; startTime?: string; fuelScored?: number };
export type MetricDetail = { result?: number; all?: number; difference?: number; array?: { uuid?: string; match: string; tournamentName?: string; dataPoint: number | null }[] };

export function noteMatchLabel(key: string) {
  const qual = /^qm(\d+)$/i.exec(shortMatchLabel(key));
  return qual ? 'Qualification ' + qual[1] : shortMatchLabel(key);
}
