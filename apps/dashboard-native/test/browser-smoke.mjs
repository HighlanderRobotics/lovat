import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { serveBrowserPreview } from '../scripts/serve-browser-preview.mjs';

const server = serveBrowserPreview(0);
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ args: ['--no-sandbox'] });
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const external = [];
  const errors = [];
  desktop.on('request', request => { if (!request.url().startsWith(origin + '/') && !request.url().startsWith('data:')) external.push(request.url()); });
  desktop.on('pageerror', error => errors.push(error.message));
  await desktop.goto(origin);
  await desktop.getByText('Browser preview · sample data only', { exact: true }).waitFor();
  await desktop.getByRole('button', { name: 'Lovat home' }).waitFor();
  await desktop.getByText('Preview Invitational', { exact: true }).waitFor();
  await desktop.getByRole('button', { name: 'Match schedule', exact: true }).click();
  await desktop.getByRole('textbox', { name: 'Search matches' }).fill('Qualification 12');
  await desktop.getByRole('button', { name: 'Qualification 12 SCOUTED' }).waitFor();
  await desktop.getByRole('button', { name: 'Qualification 13 UPCOMING' }).waitFor({ state: 'hidden' });
  await desktop.getByRole('button', { name: /^Forms/ }).click();
  await desktop.getByRole('button', { name: 'Forms library', exact: true }).click();
  await desktop.getByText('Sample pit scouting', { exact: true }).click();
  await desktop.getByText('Intake consistency', { exact: true }).waitFor();
  await desktop.getByRole('button', { name: 'Preview form' }).click();
  await desktop.getByText('Question preview', { exact: true }).waitFor();
  await desktop.getByRole('button', { name: 'Close', exact: true }).click();
  await desktop.getByRole('button', { name: 'Account settings' }).click();
  await desktop.getByText('Settings', { exact: true }).waitFor();
  await desktop.setViewportSize({ width: 744, height: 900 });
  await desktop.getByRole('tab', { name: 'Forms' }).waitFor();
  assert.equal(await desktop.getByRole('button', { name: 'Lovat home' }).count(), 0);
  await desktop.setViewportSize({ width: 820, height: 900 });
  await desktop.getByRole('button', { name: 'Lovat home' }).waitFor();
  await desktop.getByText('Settings', { exact: true }).waitFor();
  assert.equal(await desktop.getByRole('tab', { name: 'Forms' }).count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);

  const phone = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  await phone.goto(origin);
  await phone.getByRole('tab', { name: 'Home' }).waitFor();
  assert.equal(await phone.getByRole('button', { name: 'Lovat home' }).count(), 0);
  await phone.getByRole('tab', { name: 'Picklists' }).click();
  await phone.getByText('Sample alliance picks', { exact: true }).waitFor();
  await phone.getByRole('tab', { name: 'Strategy' }).click();
  await phone.getByText('Match Predictor', { exact: true }).waitFor();
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  console.log('Wide: sidebar, schedule search, form preview, settings and tablet resizing; phone: dock, picklists, strategy and fit. No external requests.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
