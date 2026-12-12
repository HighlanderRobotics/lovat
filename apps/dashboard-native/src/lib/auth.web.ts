import { Auth0Client } from '@auth0/auth0-spa-js';
import { BrowserAuthSession } from './browser-auth-session';
import { browserAuthConfig } from './browser-runtime.web';

let session: BrowserAuthSession | undefined;
let notify: (() => void) | undefined;

function browserSession() {
  const config = browserAuthConfig();
  if (!config) return;
  return session ??= new BrowserAuthSession(config, () => {
    const client = new Auth0Client({
      domain: config.domain, clientId: config.clientId, cacheLocation: 'memory',
      authorizationParams: { redirect_uri: config.origin, audience: config.audience, scope: 'openid profile email' },
    });
    return {
      checkSession: () => client.checkSession(),
      handleRedirectCallback: () => client.handleRedirectCallback(),
      isAuthenticated: () => client.isAuthenticated(),
      getTokenSilently: async () => await client.getTokenSilently() ?? '',
      loginWithRedirect: options => client.loginWithRedirect(options),
      logout: options => client.logout(options),
    };
  }, {
    href: () => window.location.href,
    clean: path => window.history.replaceState(window.history.state, document.title, path),
  }, () => notify?.());
}

export function observeSessionExpiry(callback: () => void) {
  notify = callback;
  return () => { if (notify === callback) notify = undefined; };
}
export async function signIn(signup = false): Promise<null> {
  const current = browserSession();
  if (!current) throw new Error('This browser origin is not configured for sign-in.');
  try { await current.login(signup); }
  catch { throw new Error('Could not open sign-in. Try again.'); }
  return null; // Universal Login returns in a new page load.
}
export async function readAppSession(_profileId: string): Promise<null> { return null; }
export async function verifyAppSession(_profileId: string): Promise<false> {
  throw new Error('Browser account verification is not available yet.');
}
export async function accessToken(): Promise<string | null> { return browserSession()?.getAccessToken() ?? null; }
export async function expireRejectedToken(rejected: string | null) { await browserSession()?.reject(rejected); }
export async function signOut() { await browserSession()?.logout(); }
