import { segmentName } from './lookup-metrics.ts';

export type BreakdownDetail = {
  uuid?: string; key: string; tournamentName?: string; breakdown: string | null;
  scouter?: string | null; sourceTeam?: string | number | null;
};

export function breakdownReportGroups(rows: readonly BreakdownDetail[], selected: string) {
  const matches = new Map<string, { row: BreakdownDetail; segments: Set<string> }>();
  for (const row of rows) {
    if (!row.breakdown) continue;
    // Multi-value breakdowns return one row per segment. Keep UUIDs distinct
    // when present; the legacy response has only match and attribution.
    const key = row.uuid ?? JSON.stringify([row.key, row.sourceTeam ?? null, row.scouter ?? null]);
    const entry = matches.get(key) ?? { row, segments: new Set<string>() };
    entry.segments.add(row.breakdown);
    matches.set(key, entry);
  }
  const events = new Map<string, { name: string; reports: { id: string; row: BreakdownDetail; labels: string }[] }>();
  for (const [id, { row, segments }] of matches) {
    if (!segments.has(selected)) continue;
    const event = row.key.split('_')[0];
    const group = events.get(event) ?? { name: row.tournamentName || event, reports: [] };
    group.reports.push({ id, row, labels: [...segments].map(segmentName).join(', ') });
    events.set(event, group);
  }
  return events;
}

export function breakdownMatchTitle(key: string) {
  const raw = key.split('_')[1] ?? key;
  const match = /^(qm|pm|sf|f)(\d+(?:m\d+)?)$/i.exec(raw);
  return match ? (match[1].toLowerCase() === 'qm' ? 'Q' :
    match[1].toLowerCase() === 'pm' ? 'Practice ' : 'Elimination ') + match[2] : raw.toUpperCase();
}
