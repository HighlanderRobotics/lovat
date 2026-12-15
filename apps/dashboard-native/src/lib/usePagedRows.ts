import { useCallback, useEffect, useRef, useState } from 'react';

type Page<Row> = { items: Row[]; nextSkip: number | null };
type State<Row> = {
  scope: string;
  rows: Row[];
  next: number | null;
  loading: boolean;
  error?: string;
};
const empty: never[] = [];

/** Load the first page on entry, then a single page at a time on demand. */
export function usePagedRows<Row extends { id: string }>(
  scope: string | null, fetchPage: (skip: number, signal: AbortSignal) => Promise<Page<Row>>,
) {
  const fetcher = useRef(fetchPage);
  fetcher.current = fetchPage;
  const [displayed, setDisplayed] = useState<State<Row>>();
  const cursor = useRef<State<Row> | undefined>(undefined);
  const pending = useRef<AbortController | undefined>(undefined);

  const loadMore = useCallback(() => {
    const previous = cursor.current;
    if (!previous || previous.scope !== scope || previous.next === null || pending.current) return;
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
      publish({ ...previous, rows: [...rows.values()], next: page.nextSkip, loading: false });
    }, (error: unknown) => {
      if (controller.signal.aborted) return;
      pending.current = undefined;
      publish({ ...previous, loading: false, error: error instanceof Error ? error.message : 'Could not load this page.' });
    });
  }, [scope]);

  useEffect(() => {
    if (scope === null) { setDisplayed(undefined); return; }
    cursor.current = { scope, rows: [], next: 0, loading: true };
    loadMore();
    return () => { pending.current?.abort(); pending.current = undefined; cursor.current = undefined; };
  }, [scope, loadMore]);

  const active = displayed?.scope === scope ? displayed : undefined;
  return { rows: active?.rows ?? empty, next: active?.next ?? null,
    loading: scope !== null && (active?.loading ?? true), error: active?.error, loadMore };
}
