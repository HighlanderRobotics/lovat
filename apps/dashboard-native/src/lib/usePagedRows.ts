import { useCallback, useEffect, useRef, useState } from 'react';

type Page<Row> = { items: Row[]; nextSkip: number | null };
type State<Row> = {
  scope: string;
  rows: Row[];
  next: number | null;
  loading: boolean;
  initialized: boolean;
  error?: string;
};
const empty: never[] = [];

/** Keep one scope’s loaded pages while its mounted screen is covered. */
export function usePagedRows<Row extends { id: string }>(
  scope: string, current: boolean, fetchPage: (skip: number, signal: AbortSignal) => Promise<Page<Row>>,
) {
  const fetcher = useRef(fetchPage);
  fetcher.current = fetchPage;
  const [displayed, setDisplayed] = useState<State<Row>>();
  const cursor = useRef<State<Row> | undefined>(undefined);
  const pending = useRef<AbortController | undefined>(undefined);

  const loadMore = useCallback(() => {
    const previous = cursor.current;
    if (!current || !previous || previous.scope !== scope || previous.next === null || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const publish = (state: State<Row>) => { cursor.current = state; setDisplayed(state); };
    publish({ ...previous, loading: true, error: undefined });
    void fetcher.current(previous.next, controller.signal).then(page => {
      if (controller.signal.aborted) return;
      pending.current = undefined;
      // Offset pages may overlap if a resource was added between requests.
      const rows = new Map(previous.rows.map(row => [row.id, row]));
      for (const row of page.items) rows.set(row.id, row);
      publish({ ...previous, rows: [...rows.values()], next: page.nextSkip, loading: false, initialized: true });
    }, (error: unknown) => {
      if (controller.signal.aborted) return;
      pending.current = undefined;
      publish({ ...previous, loading: false, error: error instanceof Error ? error.message : 'Could not load this page.' });
    });
  }, [scope, current]);

  useEffect(() => {
    // A different identity or catalog revision must never reuse previous rows.
    if (cursor.current?.scope !== scope) {
      cursor.current = { scope, rows: [], next: 0, loading: false, initialized: false };
      setDisplayed(undefined);
    }
    if (!current) return;
    if (!cursor.current.initialized) loadMore();
    else if (cursor.current.loading) {
      // Hiding the screen canceled the request, not the previously loaded pages.
      const restored = { ...cursor.current, loading: false };
      cursor.current = restored;
      setDisplayed(restored);
    }
    return () => { pending.current?.abort(); pending.current = undefined; };
  }, [scope, current, loadMore]);

  const active = displayed?.scope === scope ? displayed : undefined;
  return { rows: active?.rows ?? empty, next: active?.next ?? null,
    loading: current && (active?.loading ?? true), error: active?.error, loadMore };
}
