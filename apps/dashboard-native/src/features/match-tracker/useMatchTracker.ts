import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { reconcileMatchTracker, supportsMatchTracker } from './match-tracker-native';
import type { TrackerTarget } from './match-tracker-state';

export function useMatchTracker(target: TrackerTarget | null | undefined, refresh: () => void, notice: (text: string, error: boolean) => void) {
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const performing = useRef(false);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    if (!supportsMatchTracker || target === undefined) return;
    let current = true;
    const sync = () => void reconcileMatchTracker(target).then(value => {
      if (current) setActive(value);
    }).catch(() => {});
    sync();
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') sync(); });
    return () => { current = false; foreground.remove(); };
  }, [target]);

  useEffect(() => {
    if (!supportsMatchTracker || !active) return;
    const refreshSchedule = () => { if (AppState.currentState === 'active') refreshRef.current(); };
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') refreshSchedule(); });
    const timer = setInterval(refreshSchedule, 60_000);
    return () => { clearInterval(timer); foreground.remove(); };
  }, [active]);

  async function toggle() {
    if (!supportsMatchTracker || target === undefined || performing.current || (!active && !target?.content)) return;
    performing.current = true;
    setBusy(true);
    try {
      const value = await reconcileMatchTracker(target, active ? 'stop' : 'start');
      setActive(value);
      if (!active && !value) notice('Could not start the match tracker. Check Live Activities in Settings.', true);
    } catch {
      notice(active ? 'Could not stop the match tracker.' : 'Could not start the match tracker. Check Live Activities in Settings.', true);
    } finally {
      performing.current = false;
      setBusy(false);
    }
  }

  return supportsMatchTracker ? { active, busy, canStart: !!target?.content, toggle } : undefined;
}
