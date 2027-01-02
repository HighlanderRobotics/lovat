import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import { serveBrowserPreview } from '../scripts/serve-browser-preview.mjs';
import { stagingLoginOrigin as api } from '@lovat/dashboard-core';

const outputDirectory = 'dist-web-auth-smoke';
const server = serveBrowserPreview(0, { outputDirectory, connectOrigins: [api] });
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  const cli = new URL('../node_modules/expo/bin/cli', import.meta.url);
  const build = spawnSync(process.execPath, [decodeURIComponent(cli.pathname), 'export', '--platform', 'web', '--output-dir', outputDirectory, '--max-workers', '2'], {
    stdio: 'inherit',
    env: { ...process.env, EXPO_PUBLIC_LOVAT_AUTH_DASHBOARD: '1', EXPO_PUBLIC_LOVAT_API_BASE: api, EXPO_PUBLIC_LOVAT_BROWSER_PREVIEW: '0', EXPO_PUBLIC_LOVAT_BROWSER_AUTH_ORIGIN: origin },
  });
  assert.equal(build.status, 0);
  browser = await chromium.launch({args: ['--no-sandbox']});
  const page = await browser.newPage({ viewport: { width: 375, height: 667 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(12000);
  let body;
  await page.route('**/*', route => {
    const request = route.request();
    if (new URL(request.url()).origin === origin) return route.continue();
    if (request.url() !== api + '/api/auth/dashboard/email') return route.abort();
    if (request.method() === 'POST') body = request.postDataJSON();
    return route.fulfill({status: request.method() === 'OPTIONS' ? 204 : 401, headers: {
      'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST',
    }});
  });
  await page.goto(origin);
  const button = name => page.getByRole('button', {name, exact: true});
  await button('Continue with Google').waitFor();
  await button('Continue with Apple').waitFor();
  await button('Continue with email').click();
  await page.locator('input[type=email]').fill('lead@example.org');
  await page.locator('input[type=password]').fill('synthetic-only');
  await button('Sign in').click();
  await page.getByText('Check your email and password and try again.').waitFor();
  assert.deepEqual(body, {email: 'lead@example.org', password: 'synthetic-only', platform: 'web'});
  assert.equal(await page.locator('input[type=password]').inputValue(), '');
  await button('Other sign-in options').click();
  await button('Continue with Apple').waitFor();
} finally {
  await browser?.close();
  server.close();
}
