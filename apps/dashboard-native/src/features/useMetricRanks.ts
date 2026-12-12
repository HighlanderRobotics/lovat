import { request } from '../lib/api';
import { useLoad } from '../lib/load';
import type { MetricRanks } from './lookup-metrics';

export function useMetricRanks(event: string | undefined, metrics: string[]) {
  const keys = [...new Set(metrics)].sort();
  const key = event && /^2026[a-z0-9_-]+$/i.test(event) && keys.length ? event + ':' + keys.join(',') : null;
  return useLoad(key, async signal => {
    const result: MetricRanks = {};
    // The legacy rank API caps one call at 24 metric keys. Keep valid
    // rankings when a new or categorical metric is unknown to this season.
    async function batch(selected: string[]): Promise<void> {
      try {
        const query = new URLSearchParams({ metrics: selected.join(',') });
        const data = await request<{ metrics: MetricRanks }>(
          '/v1/analysis/tournament/' + encodeURIComponent(event!) + '/metric-rankings?' + query, { signal });
        Object.assign(result, data.metrics);
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof Error && error.message === 'Unknown numeric metric') {
          if (selected.length > 1) {
            const middle = Math.ceil(selected.length / 2);
            await batch(selected.slice(0, middle));
            await batch(selected.slice(middle));
          }
          return;
        }
        throw error;
      }
    }
    for (let i = 0; i < keys.length; i += 24) await batch(keys.slice(i, i + 24));
    return result;
  });
}
