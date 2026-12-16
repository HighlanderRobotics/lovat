import type { Match } from '../../lib/api.ts';

export function allianceStats(scores?: NonNullable<Match['scores']>['red']) {
  return [
    { label: 'Fouls', value: count(scores?.fouls) },
    { label: 'Auto Climb', value: count(scores?.autoClimb) },
    { label: 'Climb', value: count(scores?.climb) },
  ];
}

function count(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

type MatchNote = { match?: string; notes?: unknown; robotBrokeDescription?: unknown; sourceTeam?: number; scouterName?: unknown };
export function notesForMatch(value: unknown, matchKey: string, viewerTeam?: number) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row: MatchNote | null) => {
    if (typeof row?.match !== 'string') return [];
    const [event, match, station, ...extra] = row.match.split('_');
    if (event + '_' + match !== matchKey || extra.length !== 0 ||
        (station !== undefined && !/^[0-5]$/.test(station))) return [];
    // The API filters sources and redacts other teams' scouter names. Keep that restriction in the view, too.
    const author = typeof row.scouterName === 'string' && viewerTeam != null && row.sourceTeam === viewerTeam
      ? row.scouterName.trim() : undefined;
    return [
      { text: row.notes, kind: 'Note' },
      { text: row.robotBrokeDescription, kind: 'Robot issue' },
    ].flatMap(({ text, kind }) => typeof text === 'string' && text.trim() ? [{ text: text.trim(), kind, author }] : []);
  });
}
