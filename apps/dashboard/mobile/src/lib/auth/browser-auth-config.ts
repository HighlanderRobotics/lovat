export type BrowserAuthConfig = { origin: string; apiOrigin: string; domain: string; clientId: string; audience: string };

function plainOrigin(input: string | undefined) {
  if (!input) return;
  try {
    const url = new URL(input);
    const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
    if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) return;
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return;
    return url.origin;
  } catch { return; }
}

export function resolveBrowserAuth(config: Partial<BrowserAuthConfig>, pageOrigin: string): BrowserAuthConfig | undefined {
  const origin = plainOrigin(config.origin);
  const apiOrigin = plainOrigin(config.apiOrigin);
  const domain = config.domain;
  if (!origin || origin !== pageOrigin || !apiOrigin || !domain || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]+$/i.test(domain)) return;
  if (!config.clientId || !/^[a-zA-Z0-9_-]+$/.test(config.clientId)) return;
  if (!config.audience || !/^https:\/\/[^\s]+$/.test(config.audience)) return;
  try {
    const audience = new URL(config.audience);
    if (!audience.hostname || audience.username || audience.password || audience.hash) return;
  } catch { return; }
  return { origin, apiOrigin, domain, clientId: config.clientId, audience: config.audience };
}

export function browserCallback(href: string, expectedOrigin: string) {
  const url = new URL(href);
  const oauth = ['code', 'state', 'error', 'error_description', 'session_state'];
  if (url.origin !== expectedOrigin || url.pathname !== '/' || (!url.searchParams.has('code') && !url.searchParams.has('error'))) return;
  const valid = url.searchParams.getAll('state').length === 1 && !!url.searchParams.get('state') &&
    (url.searchParams.getAll('code').length === 1 || url.searchParams.getAll('error').length === 1) &&
    !(url.searchParams.has('code') && url.searchParams.has('error'));
  for (const key of oauth) url.searchParams.delete(key);
  return { valid, cleanPath: url.pathname + url.search + url.hash };
}

// Keep the challenge-based browser flow out of the production tenant and API.
export function isVerifiedBrowserSandbox(config: BrowserAuthConfig) {
  return config.apiOrigin.startsWith('https://') &&
    new URL(config.apiOrigin).hostname.replace(/\.$/, '') !== 'api.lovat.app' &&
    config.domain.toLowerCase() !== 'lovat.us.auth0.com' &&
    new URL(config.audience).hostname.replace(/\.$/, '') !== 'api.lovat.app';
}
