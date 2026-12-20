import { useEffect, useState } from 'react';
import { loadView, type LoadResult } from './load-view';

export function useLoad<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>, retainOnRefresh = false) {
  const [result, set] = useState<LoadResult<T>>();
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (key === null) { set(undefined); return; }
    const controller = new AbortController();
    let active = true;
    // Retain only a successful snapshot for this exact key. Callers opt in
    // with an identity/permission-scoped key, not an unscoped endpoint name.
    set(previous => retainOnRefresh && previous?.key === key && previous.value !== undefined ? previous : undefined);
    void load(controller.signal).then(value => {
      if (active) set({ key, request: refresh, value });
    }, (error: unknown) => {
      if (active) set({ key, request: refresh, error: error instanceof Error ? error.message : 'Could not load this page.' });
    });
    return () => { active = false; controller.abort(); };
    // The key identifies every input to the loader.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, refresh, retainOnRefresh]);
  return { ...loadView(result, key, refresh, retainOnRefresh), reload: () => setRefresh(value => value + 1) };
}
