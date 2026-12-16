import type { Route } from '../navigation/navigation';

export type DashboardScreen = Exclude<Route['name'], 'root'> | `tab:${Extract<Route, { name: 'root' }>['tab']}`;
export function dashboardScreen(route: Route): DashboardScreen {
  // Only the route discriminant and fixed tab name are analytics properties.
  return route.name === 'root' ? `tab:${route.tab}` : route.name;
}

type Environment = 'staging' | 'production';
type Platform = 'ios' | 'android';
type Config = { endpoint: string; key: string; environment: Environment; platform: Platform; version: string };
type Event = {
  event: 'dashboard screen viewed' | 'dashboard screen failed';
  timestamp: string;
  properties: {
    distinct_id: string; screen: DashboardScreen; eventSource: 'dashboard-native';
    environment: Environment; $os_name: Platform; $geoip_disable: true; appVersion: string;
    errorCode?: 'RENDER_ERROR';
  };
};
const hosts = ['https://us.i.posthog.com', 'https://eu.i.posthog.com'];
const batchSize = 10;
const maxQueue = 30;
const flushDelay = 1000;
const requestTimeout = 4000;

export function posthogConfig(platform: string, version: string, key?: string, host?: string, environment?: string): Config | null {
  if (platform !== 'ios' && platform !== 'android') return null;
  if ((environment !== 'staging' && environment !== 'production') || !key || !/^phc_[a-zA-Z0-9_-]+$/.test(key)) return null;
  const origin = (host || hosts[0]).trim().replace(/\/+$/, '');
  if (!hosts.includes(origin)) return null;
  return { endpoint: origin + '/batch/', key, environment, platform, version };
}

export function createDashboardAnalytics(config: Config | null, accountId: string, send = globalThis.fetch) {
  // Match the verified profile ID used by Server telemetry. Don't accept an
  // email, a token, synthetic placeholder, or an arbitrary identifier.
  if (!config || typeof accountId !== 'string' || accountId.length > 128 ||
      !/^(?:[a-zA-Z0-9_-]+\|)+[a-zA-Z0-9._~-]+$/.test(accountId)) return null;

  const { endpoint, key, environment, platform, version } = config;
  const queue: Event[] = [];
  let pending: AbortController | undefined;
  let scheduled: ReturnType<typeof setTimeout> | undefined;
  let lastView: string | undefined;
  function cancelTimer() {
    clearTimeout(scheduled);
    scheduled = undefined;
  }
  function schedule() {
    if (!scheduled && !pending && queue.length) scheduled = setTimeout(() => { void flush(); }, flushDelay);
  }
  async function flush() {
    cancelTimer();
    if (pending || !queue.length) return;
    const batch = queue.splice(0, batchSize);
    const controller = new AbortController();
    pending = controller;
    const timeout = setTimeout(() => controller.abort(), requestTimeout);
    try {
      await send(endpoint, {
        method: 'POST', signal: controller.signal, credentials: 'omit', redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: key, batch }),
      });
    } catch {
      // Analytics is best-effort. No retries, console payloads, or UI errors.
    } finally {
      clearTimeout(timeout);
      if (pending === controller) {
        pending = undefined;
        schedule();
      }
    }
  }
  function capture(event: Event['event'], screen: DashboardScreen) {
    if (queue.length === maxQueue) queue.shift();
    queue.push({
      event,
      timestamp: new Date().toISOString(),
      properties: {
        distinct_id: accountId, screen, eventSource: 'dashboard-native', environment,
        $os_name: platform, $geoip_disable: true, appVersion: version,
        ...(event === 'dashboard screen failed' ? { errorCode: 'RENDER_ERROR' } : {}),
      },
    });
    if (queue.length >= batchSize && !pending) void flush();
    else schedule();
  }
  return {
    view(localKey: string, screen: DashboardScreen) {
      if (lastView === localKey) return;
      lastView = localKey; // Used only to deduplicate renders, never serialized.
      capture('dashboard screen viewed', screen);
    },
    screenFailed(screen: DashboardScreen) { capture('dashboard screen failed', screen); },
    flush,
    reset() {
      queue.length = 0;
      lastView = undefined;
      cancelTimer();
      pending?.abort();
      pending = undefined;
    },
  };
}
