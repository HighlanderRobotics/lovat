import { Auth0Client } from '@auth0/auth0-spa-js';
import { BrowserAuthSession } from './browser-auth-session';
import { BrowserVerifiedSession } from './browser-verified-session';
import { expo } from '../../../app.json';
import { browserAuthConfig, usesVerifiedBrowserSession } from '../browser/browser-runtime.web';

let session: BrowserAuthSession | BrowserVerifiedSession | undefined;
let notify: (() => void) | undefined;

function browserSession() {
  const config = browserAuthConfig();
  if (!config) return;
  if (session) return session;
  if (usesVerifiedBrowserSession) return session = new BrowserVerifiedSession(config, expo.version, {
    href: () => window.location.href, storage: window.sessionStorage,
    navigate: url => window.location.assign(url),
    clean: path => window.history.replaceState(window.history.state, document.title, path),
    fetch: (input, options) => window.fetch(input, options),
  }, () => notify?.());
  return session = new BrowserAuthSession(config, () => {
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
export async function readAppSession(profileId: string): Promise<string | null> {
  const current = browserSession();
  return current instanceof BrowserVerifiedSession ? current.readBinding(profileId) : null;
}
export async function verifyAppSession(profileId: string): Promise<boolean> {
  const current = browserSession();
  if (!(current instanceof BrowserVerifiedSession)) throw new Error('Account verification is not enabled on this browser origin.');
  await current.login(false, profileId);
  return false; // Fresh browser session after the redirect; never replay a queued support message.
}
export async function accessToken(): Promise<string | null> { return browserSession()?.getAccessToken() ?? null; }
export async function expireRejectedToken(rejected: string | null) { await browserSession()?.reject(rejected); }
export async function signOut() { await browserSession()?.logout(); }
