import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browserCallback, resolveBrowserAuth } from '../../../src/lib/auth/browser-auth-config.ts';
import { BrowserAuthSession } from '../../../src/lib/auth/browser-auth-session.ts';

const config = { origin: 'https://dashboard.example.com', apiOrigin: 'https://api.example.com', domain: 'login.example.com',
  clientId: 'test-client', audience: 'https://api.example.com' };

test('auth activates only for the explicitly configured secure browser origin and full SPA settings', () => {
  assert.deepEqual(resolveBrowserAuth(config, config.origin), config);
  assert.equal(resolveBrowserAuth(config, 'https://unapproved.example'), undefined);
  assert.equal(resolveBrowserAuth({ ...config, domain: 'login.example.com/elsewhere' }, config.origin), undefined);
  assert.equal(resolveBrowserAuth({ ...config, apiOrigin: 'https://other.example/path' }, config.origin), undefined);
  assert.equal(resolveBrowserAuth({ ...config, apiOrigin: 'https://account:secret@other.example' }, config.origin), undefined);
  assert.equal(resolveBrowserAuth({ ...config, audience: undefined }, config.origin), undefined);
  assert.equal(resolveBrowserAuth({ ...config, origin: 'http://dashboard.example.com' }, 'http://dashboard.example.com'), undefined);
  assert.ok(resolveBrowserAuth({ ...config, origin: 'http://localhost:4181' }, 'http://localhost:4181'));
});

test('callback cleanup preserves non-OAuth parameters, rejects malformed results and ignores wrong paths', () => {
  assert.deepEqual(browserCallback(config.origin + '/?tab=home&code=one&state=ok', config.origin), { valid: true, cleanPath: '/?tab=home' });
  assert.deepEqual(browserCallback(config.origin + '/?code=one&state=x&state=y', config.origin), { valid: false, cleanPath: '/' });
  assert.deepEqual(browserCallback(config.origin + '/?code=one&error=fail&state=x', config.origin), { valid: false, cleanPath: '/' });
  assert.equal(browserCallback(config.origin + '/other?code=one&state=x', config.origin), undefined);
});

function fake(href = config.origin + '/') {
  let access = false;
  let token = 'initial-token';
  const calls = { callback: 0, cleared: [], expiry: 0, logouts: [], login: [], silent: 0 };
  const sdk = {
    checkSession: async () => {},
    handleRedirectCallback: async () => { calls.callback++; access = true; },
    isAuthenticated: async () => access,
    getTokenSilently: async () => { calls.silent++; return token; },
    loginWithRedirect: async opts => { calls.login.push(opts); },
    logout: async opts => { access = false; calls.logouts.push(opts); },
  };
  const session = new BrowserAuthSession(config, () => sdk, {
    href: () => href, clean: path => { calls.cleared.push(path); href = config.origin + path; },
  }, () => calls.expiry++);
  return { sdk, calls, session, setToken: value => { token = value; } };
}

test('concurrent initialization invokes the SDK callback once and cleans the callback URL', async () => {
  const { calls, session } = fake(config.origin + '/?code=one&state=ok&tab=home');
  assert.deepEqual(await Promise.all([session.getAccessToken(), session.getAccessToken()]), ['initial-token', 'initial-token']);
  assert.equal(calls.callback, 1);
  assert.deepEqual(calls.cleared, ['/?tab=home']);
  await session.login(true);
  assert.deepEqual(calls.login, [{ authorizationParams: { screen_hint: 'signup' } }]);
});

test('a malformed callback never reaches token exchange and the next check can recover signed out', async () => {
  const { calls, session } = fake(config.origin + '/?code=one');
  await assert.rejects(session.getAccessToken(), /Sign-in couldn’t be completed/);
  assert.equal(calls.callback, 0);
  assert.deepEqual(calls.cleared, ['/']);
  assert.equal(await session.getAccessToken(), null);
});

test('an old 401 cannot clear a renewed token and clearing the current token is local', async () => {
  const { calls, session, setToken } = fake(config.origin + '/?code=one&state=ok');
  await session.getAccessToken();
  setToken('new-token');
  await session.getAccessToken();
  await session.reject('initial-token');
  assert.equal(calls.logouts.length, 0);
  await session.reject('new-token');
  assert.deepEqual(calls.logouts, [{ openUrl: false, logoutParams: { returnTo: config.origin } }]);
  assert.equal(calls.expiry, 1);
  assert.equal(await session.getAccessToken(), null);
});

test('a slow renewal cannot restore a session after sign-out', async () => {
  let begin;
  const started = new Promise(resolve => { begin = resolve; });
  let resolveAccess;
  const lateAccess = new Promise(resolve => { resolveAccess = resolve; });
  let clients = 0;
  const session = new BrowserAuthSession(config, () => {
    const first = ++clients === 1;
    return {
      checkSession: async () => {},
      handleRedirectCallback: async () => {},
      isAuthenticated: async () => first,
      getTokenSilently: () => { begin(); return lateAccess; },
      loginWithRedirect: async () => {},
      logout: async () => {},
    };
  }, { href: () => config.origin + '/', clean: () => {} }, () => {});
  const verification = session.getAccessToken();
  await started;
  await session.logout();
  resolveAccess('late-token');
  assert.equal(await verification, null);
  assert.equal(await session.getAccessToken(), null);
  assert.equal(clients, 2);
});
