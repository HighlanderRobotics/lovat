import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import { serveBrowserPreview } from '../scripts/serve-browser-preview.mjs';

const provider = 'https://login.lovat.invalid';
const api = 'https://api.lovat.invalid';
const server = serveBrowserPreview(0, { outputDirectory: 'dist-web-auth-smoke', connectOrigins: [provider, api] });
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const cli = new URL('../node_modules/expo/bin/cli', import.meta.url);
const jwtPart = object => Buffer.from(JSON.stringify(object)).toString('base64url');
let browser;
try {
  const built = spawnSync(process.execPath, [decodeURIComponent(cli.pathname), 'export', '--platform', 'web', '--output-dir', 'dist-web-auth-smoke', '--max-workers', '2'], {
    stdio: 'ignore',
    env: { ...process.env, EXPO_PUBLIC_LOVAT_BROWSER_PREVIEW: '0', EXPO_PUBLIC_LOVAT_BROWSER_AUTH_ORIGIN: origin,
      EXPO_PUBLIC_LOVAT_BROWSER_AUTH0_DOMAIN: 'login.lovat.invalid', EXPO_PUBLIC_LOVAT_BROWSER_AUTH0_CLIENT_ID: 'synthetic-spa',
      EXPO_PUBLIC_LOVAT_BROWSER_AUTH0_AUDIENCE: api, EXPO_PUBLIC_LOVAT_API_BASE: api },
  });
  assert.equal(built.status, 0, 'authenticated web bundle must build');
  browser = await chromium.launch({ args: ['--no-sandbox'] });
  const context = await browser.newContext();
  const calls = { authorize: 0, token: 0, profile: 0, logout: 0, unexpected: [] };
  let nonce;
  const cors = { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'Authorization, Content-Type, Auth0-Client',
    'access-control-allow-methods': 'GET,POST,OPTIONS' };
  await context.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === origin) return route.continue();
    if (req.method() === 'OPTIONS' && [api, provider].includes(url.origin)) return route.fulfill({ status: 204, headers: cors });
    if (url.origin === provider && url.pathname === '/authorize') {
      calls.authorize++;
      assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
      assert.match(url.searchParams.get('code_challenge'), /^[\w-]{43}$/);
      assert.equal(url.searchParams.get('redirect_uri'), origin);
      assert.equal(url.searchParams.get('audience'), api);
      nonce = url.searchParams.get('nonce');
      const state = url.searchParams.get('state');
      assert.ok(state && nonce);
      return route.fulfill({ status: 302, headers: { location: origin + '/?code=synthetic-code&state=' + encodeURIComponent(state) } });
    }
    if (url.origin === provider && url.pathname === '/oauth/token') {
      calls.token++;
      const body = new URLSearchParams(req.postData());
      assert.equal(body.get('code'), 'synthetic-code');
      assert.ok(body.get('code_verifier'));
      const now = Math.floor(Date.now() / 1000);
      const idToken = jwtPart({ alg: 'RS256', typ: 'JWT' }) + '.' + jwtPart({
        iss: provider + '/', aud: 'synthetic-spa', sub: 'auth0|fixture', nonce, exp: now + 1200, iat: now, name: 'Browser Tester',
      }) + '.dGVzdA';
      return route.fulfill({ status: 200, headers: cors, json: {
        access_token: 'fixture-access-token', id_token: idToken, token_type: 'Bearer', expires_in: 1200, scope: 'openid profile email',
      } });
    }
    if (url.origin === api && url.pathname === '/v1/manager/profile') {
      calls.profile++;
      assert.equal(req.headers().authorization, 'Bearer fixture-access-token');
      assert.equal(req.headers()['x-lovat-error-format'], undefined);
      return route.fulfill({ status: 200, headers: cors, json: { id: 'fixture-profile', username: 'Browser Tester',
        email: 'fixture@example.invalid', role: 'ANALYST', team: { team: { number: 9901, name: 'Sample Team' } } } });
    }
    if (url.origin === api && url.pathname === '/v1/manager/registeredteams/9901/registrationstatus') {
      return route.fulfill({ status: 200, headers: cors, json: { status: 'REGISTERED_ON_TEAM' } });
    }
    if (url.origin === api && url.pathname === '/v1/manager/settings/sources') {
      return route.fulfill({ status: 200, headers: cors, json: {
        teamSourceRule: { mode: 'EXCLUDE', items: [] }, tournamentSourceRule: { mode: 'EXCLUDE', items: [] },
      } });
    }
    if (url.origin === provider && url.pathname === '/v2/logout') {
      calls.logout++;
      return route.fulfill({ status: 302, headers: { location: origin } });
    }
    calls.unexpected.push(req.url());
    return route.abort();
  });
  const page = await context.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(origin);
  await page.getByText('Sign in', { exact: true }).click();
  await page.waitForFunction(() => !window.location.search);
  await page.getByRole('button', { name: 'Lovat home' }).waitFor({ timeout: 8000 }).catch(async error => {
      console.error(JSON.stringify({ calls, screen: (await page.locator('body').innerText()).slice(0, 500) }));
      throw error;
    });
  assert.equal(calls.authorize, 1);
  assert.equal(calls.token, 1);
  assert.ok(calls.profile > 0);
  assert.deepEqual(calls.unexpected, []);
  const browserStorage = await page.evaluate(() => [...Object.values(localStorage), ...Object.values(sessionStorage)].join(' '));
  assert.equal(browserStorage.includes('fixture-access-token'), false);
  await page.getByRole('button', { name: 'Account settings' }).click();
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await page.getByText('Log out of Lovat?', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Log out', exact: true }).last().click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
  assert.equal(calls.logout, 1);
  await page.goto(origin + '/?code=unmatched&state=unmatched');
  await page.getByText('Sign-in couldn’t be completed. Try signing in again.', { exact: true }).waitFor();
  assert.equal(calls.token, 1);
  assert.equal(new URL(page.url()).search, '');
  assert.deepEqual(calls.unexpected, []);
  console.log('Configured browser exercised the real SDK PKCE exchange and logout against an intercepted provider and API. It rejected an unmatched callback and kept access tokens out of browser storage.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
