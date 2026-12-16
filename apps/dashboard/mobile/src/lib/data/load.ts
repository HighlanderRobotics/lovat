import { useEffect, useState } from 'react';

export function useLoad<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>) {
  const [result, set] = useState<{ key: string; value?: T; error?: string }>();
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    let active = true;
    set(undefined);
    void load(controller.signal).then(value => {
      if (active) set({ key, value });
    }, (error: unknown) => {
      if (active) set({ key, error: error instanceof Error ? error.message : 'Could not load this page.' });
    });
    return () => { active = false; controller.abort(); };
    // The key identifies every input to the loader.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, refresh]);
  const current = result?.key === key ? result : undefined;
  return { data: current?.value, error: current?.error, loading: key !== null && !current, reload: () => setRefresh(value => value + 1) };
}
