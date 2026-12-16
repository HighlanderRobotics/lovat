import { useEffect, useRef, useState } from 'react';
import { apiOrigin } from '../../lib/api-origin';
import { schedule, type Profile } from '../../lib/api';
import { beginSchedule, confirmSchedule, failSchedule, scheduleForScope, type ScheduleState } from './schedule-refresh';

export function useScheduleRefresh(event: string | null, profile: Profile) {
  const scope = event && profile.id ? JSON.stringify([apiOrigin, profile.id, profile.team?.team.number, profile.role, event]) : null;
  const [state, setState] = useState<ScheduleState>();
  const [refresh, setRefresh] = useState(0);
  const sequence = useRef(0);
  useEffect(() => {
    if (scope === null || !event) { setState(undefined); return; }
    const controller = new AbortController();
    const request = ++sequence.current;
    setState(previous => beginSchedule(previous, scope, request));
    void schedule(event, controller.signal).then(
      data => { if (!controller.signal.aborted) setState(previous => confirmSchedule(previous, scope, request, data)); },
      error => { if (!controller.signal.aborted) setState(previous => failSchedule(previous, scope, request, error)); },
    );
    return () => controller.abort();
  }, [event, refresh, scope]);
  const visible = scheduleForScope(state, scope);
  return { data: visible?.data, error: visible?.error, denied: visible?.denied,
    unconfirmed: visible?.unconfirmed ?? false, stale: visible?.stale ?? false,
    loading: scope !== null && (visible?.loading ?? true), reload: () => setRefresh(value => value + 1) };
}
