import type { Match } from '../../lib/api';
import { ApiError, isTemporaryReadError } from '../../lib/request-error.ts';

export type ScheduleState = {
  scope: string;
  request: number;
  data?: Match[];
  publicSnapshot?: Match[];
  loading: boolean;
  unconfirmed?: boolean;
  stale?: boolean;
  denied?: boolean;
  error?: string;
};

function publicMatch(match: Match): Match {
  const slot = ({ number }: { number: number }) => ({ number, scouters: [], externalReports: 0 });
  const score = ({ score, rankingBonuses, fouls, autoClimb, climb }: NonNullable<Match['scores']>['red']) =>
    ({ score, rankingBonuses: Array.isArray(rankingBonuses) ? rankingBonuses.slice() : undefined, fouls, autoClimb, climb });
  return { key: match.key, label: match.label, number: match.number, qualification: match.qualification,
    phase: match.phase, scouted: false, red: match.red.map(slot), blue: match.blue.map(slot),
    scores: match.scores?.red && match.scores.blue ? { red: score(match.scores.red), blue: score(match.scores.blue) } : undefined };
}

export function beginSchedule(previous: ScheduleState | undefined, scope: string, request: number): ScheduleState {
  const publicSnapshot = previous?.scope === scope ? previous.publicSnapshot : undefined;
  return { scope, request, data: publicSnapshot, publicSnapshot, loading: true,
    unconfirmed: publicSnapshot !== undefined, stale: publicSnapshot !== undefined && previous?.stale };
}

export function confirmSchedule(previous: ScheduleState | undefined, scope: string, request: number, data: Match[]) {
  if (previous?.scope !== scope || previous.request !== request) return previous;
  return { scope, request, data, publicSnapshot: data.map(publicMatch), loading: false };
}

export function failSchedule(previous: ScheduleState | undefined, scope: string, request: number, error: unknown): ScheduleState | undefined {
  if (previous?.scope !== scope || previous.request !== request) return previous;
  const denied = error instanceof ApiError && (error.status === 401 || error.status === 403);
  const snapshot = isTemporaryReadError(error) ? previous.publicSnapshot : undefined;
  if (snapshot !== undefined) return { scope, request, data: snapshot, publicSnapshot: snapshot, loading: false, unconfirmed: true, stale: true };
  return { scope, request, loading: false, denied, error: error instanceof Error ? error.message : 'Could not load the match schedule.' };
}

export function scheduleForScope(previous: ScheduleState | undefined, scope: string | null): ScheduleState | undefined {
  return scope && previous?.scope === scope ? previous : undefined;
}
