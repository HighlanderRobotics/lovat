import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BrowserVerifiedSession } from '../../../src/lib/auth/browser-verified-session.ts';
import { isVerifiedBrowserSandbox } from '../../../src/lib/auth/browser-auth-config.ts';

const config = { origin: 'https://dash.example.invalid', apiOrigin: 'https://api.example.invalid',
  domain: 'login.example.invalid', audience: 'https://api.example.invalid', clientId: 'approved-spa' };

function setup(options = {}) {
  const data = new Map();
  const calls = [];
  const navigations = [];
  let href = config.origin + '/';
  let expired = 0;
  let authorize;
  const env = {
    href: () => href,
    clean: path => { href = config.origin + path; },
    navigate: url => { navigations.push(url); },
    storage: { getItem: key => data.get(key) ?? null, removeItem: key => data.delete(key), setItem: (key, val) => data.set(key, val) },
    fetch: async (raw, request) => {
      const url = new URL(raw);
      const path = url.pathname;
      calls.push(path);
      assert.equal(request.credentials, 'omit');
      assert.equal(request.redirect, 'error');
      assert.equal(request.cache, 'no-store');
      if (path === '/v2/app/auth/challenges') {
        assert.equal(JSON.parse(request.body).clientId, config.clientId);
        return Response.json({ data: { challengeId: 'challenge', nonce: 'server-nonce' } });
      }
      if (path === '/oauth/token') {
        const verifier = request.body.get('code_verifier');
        const sha = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
        assert.equal(Buffer.from(sha).toString('base64url'), authorize.searchParams.get('code_challenge'));
        return Response.json({ access_token: 'synthetic-token', id_token: 'synthetic-id-token',
          expires_in: options.expiry ?? 120 });
      }
      assert.equal(request.headers.Authorization, 'Bearer synthetic-token');
      if (path === '/v1/manager/profile') return Response.json({ id: options.profile ?? 'profile-1' });
      if (path === '/v2/app/auth/sessions') {
        assert.equal(JSON.parse(request.body).idToken, 'synthetic-id-token');
        const installation = JSON.parse(request.body).installation;
        assert.equal(installation.platform, 'web');
        assert.equal(installation.appVersion, '26.0.4');
        return Response.json({ data: { sessionToken: 'synthetic-binding' } });
      }
      assert.equal(request.headers['X-Lovat-Session'], 'synthetic-binding');
      if (path === '/v2/app/auth/bootstrap') {
        assert.equal(url.searchParams.get('clientSchemaVersion'), '2');
        await options.bootstrap;
        if (options.invalidBootstrap) return Response.json({ data: {} });
        return Response.json({ data: { accountState: 'ready' } });
      }
      if (path === '/v2/app/auth/logout') return Response.json({ data: {} });
      throw new Error('Unexpected request: ' + raw);
    },
  };
  const client = (clientConfig = config) => new BrowserVerifiedSession(clientConfig, '26.0.4', env, () => expired++);
  async function redirect({ profileId, state, transactionExpires } = {}) {
    const pending = client();
    await Promise.all([pending.login(false, profileId), pending.login(false, profileId)]);
    authorize = new URL(navigations.at(-1));
    assert.equal(authorize.searchParams.get('nonce'), 'server-nonce');
    assert.equal(authorize.searchParams.get('code_challenge_method'), 'S256');
    const expectedState = authorize.searchParams.get('state');
    href = config.origin + '/?code=example-code&state=' + (state ?? expectedState);
    if (transactionExpires) {
      const [key, contents] = [...data][0];
      data.set(key, JSON.stringify({ ...JSON.parse(contents), expires: transactionExpires }));
    }
  }
  return { data, calls, navigations, client, redirect, href: () => href, expired: () => expired };
}

test('verified sessions require a separate HTTPS sandbox API and Auth0 tenant', () => {
  assert.equal(isVerifiedBrowserSandbox(config), true);
  for (const change of [{ apiOrigin: 'http://127.0.0.1' }, { apiOrigin: 'https://api.lovat.app:8443' },
    { domain: 'LOVAT.US.AUTH0.COM' }, { audience: 'https://api.lovat.app/' }]) {
    assert.equal(isVerifiedBrowserSandbox({ ...config, ...change }), false);
  }
});

test('uses the server nonce and PKCE; the bound session is memory-only and scoped to its profile', async () => {
  const h = setup();
  await h.redirect();
  const session = h.client();
  assert.deepEqual(await Promise.all([session.getAccessToken(), session.readBinding('profile-1')]), ['synthetic-token', 'synthetic-binding']);
  assert.equal(await session.readBinding('profile-2'), null);
  assert.equal(await h.client().getAccessToken(), null);
  assert.equal(h.data.size, 0);
  assert.equal(h.href(), config.origin + '/');
  assert.deepEqual(h.calls, ['/v2/app/auth/challenges', '/oauth/token', '/v1/manager/profile', '/v2/app/auth/sessions', '/v2/app/auth/bootstrap']);
  await session.logout();
  assert.equal(await session.getAccessToken(), null);
  assert.equal(h.calls.at(-1), '/v2/app/auth/logout');
  assert.equal(new URL(h.navigations.at(-1)).pathname, '/v2/logout');
});

test('mismatched or expired callback never exchanges the code, and cannot be replayed', async () => {
  for (const change of [{ state: 'different' }, { transactionExpires: Date.now() - 1 }]) {
    const h = setup();
    await h.redirect(change);
    const session = h.client();
    await assert.rejects(session.getAccessToken(), /couldn’t be completed/);
    assert.equal(await session.getAccessToken(), null);
    assert.deepEqual(h.calls, ['/v2/app/auth/challenges']);
    assert.equal(h.data.size, 0);
  }
});

test('reverification cannot switch to a different account', async () => {
  const h = setup({ profile: 'unexpected-profile' });
  await h.redirect({ profileId: 'profile-1' });
  await assert.rejects(h.client().getAccessToken(), /same Lovat account/);
  assert.equal(h.calls.includes('/v2/app/auth/sessions'), false);
});

test('bootstrap must succeed before a token is published', async () => {
  const h = setup({ invalidBootstrap: true });
  await h.redirect();
  const session = h.client();
  await assert.rejects(session.getAccessToken(), /couldn’t be completed/);
  assert.equal(await session.readBinding('profile-1'), null);
  assert.equal(h.calls.at(-1), '/v2/app/auth/logout');
});

test('late verification cannot revive a cleared session', async () => {
  let finish;
  const h = setup({ bootstrap: new Promise(resolve => { finish = resolve; }) });
  await h.redirect();
  const session = h.client();
  const token = session.getAccessToken();
  while (!h.calls.includes('/v2/app/auth/bootstrap')) await new Promise(resolve => setTimeout(resolve, 1));
  await session.reject(null);
  finish();
  assert.equal(await token, null);
  assert.equal(await session.readBinding('profile-1'), null);
  assert.equal(h.expired(), 1);
});
