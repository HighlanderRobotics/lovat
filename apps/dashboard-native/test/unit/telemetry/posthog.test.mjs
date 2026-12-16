import assert from 'node:assert/strict';
import test from 'node:test';
import { createDashboardAnalytics, dashboardScreen, posthogConfig } from '../../../src/lib/telemetry/posthog.ts';

const config = posthogConfig('ios', '26.0.4', 'phc_fixture', undefined, 'staging');

test('analytics fails closed for unconfigured builds, web, credentials and unknown collectors', () => {
  for (const args of [
    ['web', '26.0.4', 'phc_fixture', undefined, 'staging'],
    ['ios', '26.0.4', undefined, undefined, 'staging'],
    ['ios', '26.0.4', 'phc_fixture'],
    ['ios', '26.0.4', 'phx_private', undefined, 'production'],
    ['ios', '26.0.4', 'phc_fixture', 'https://us.i.posthog.com.evil.example', 'production'],
    ['ios', '26.0.4', 'phc_fixture', 'https://us.i.posthog.com/something', 'production'],
  ]) assert.equal(posthogConfig(...args), null);
  assert.equal(posthogConfig('android', '26.0.4', 'phc_fixture', 'https://eu.i.posthog.com/', 'production').endpoint,
    'https://eu.i.posthog.com/batch/');
  assert.equal(createDashboardAnalytics(null, 'auth0|fixture'), null);
  for (const id of ['', 'test@example.test', 'auth0|test@example.test', 'fixture', 'lovat-server']) {
    assert.equal(createDashboardAnalytics(config, id), null);
  }
});

test('registered screen names deduplicate rerenders without leaking route or failure data', async () => {
  const seen = [];
  const analytics = createDashboardAnalytics(config, 'auth0|fixtureA', async (url, options) => {
    seen.push({ url, options, body: JSON.parse(options.body) });
  });
  const route = { name: 'report', id: 'never-send-id', attribution: 'never-send-name', team: 8033 };
  const key = JSON.stringify(route);
  analytics.view(key, dashboardScreen(route));
  analytics.view(key, dashboardScreen(route));
  analytics.screenFailed(dashboardScreen(route));
  analytics.view('other-report', 'report');
  analytics.view('tab', dashboardScreen({ name: 'root', tab: 'Home' }));
  await analytics.flush();
  assert.equal(seen.length, 1);
  const [{ url, options, body }] = seen;
  assert.equal(url, 'https://us.i.posthog.com/batch/');
  assert.equal(options.credentials, 'omit');
  assert.deepEqual(options.headers, { 'Content-Type': 'application/json' });
  assert.doesNotMatch(options.body, /never-send-|other-report|8033|\$set/);
  assert.equal(body.api_key, 'phc_fixture');
  assert.deepEqual(body.batch.map(e => [e.event, e.properties.screen, e.properties.errorCode]), [
    ['dashboard screen viewed', 'report', undefined],
    ['dashboard screen failed', 'report', 'RENDER_ERROR'],
    ['dashboard screen viewed', 'report', undefined],
    ['dashboard screen viewed', 'tab:Home', undefined],
  ]);
  assert.deepEqual(body.batch[0].properties, {
    distinct_id: 'auth0|fixtureA', screen: 'report', eventSource: 'dashboard-native',
    environment: 'staging', $os_name: 'ios', $geoip_disable: true, appVersion: '26.0.4',
  });
});

test('sign-out discards queued events and aborts old in-flight telemetry; failures never retry', async () => {
  let oldSignal;
  const first = createDashboardAnalytics(config, 'auth0|accountA', async (_url, options) => {
    oldSignal = options.signal;
    await new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(Error('dropped'))));
  });
  first.view('A', 'tab:Home');
  const sent = first.flush();
  first.view('B', 'tab:Forms');
  first.reset();
  assert.equal(oldSignal.aborted, true);
  await sent;
  await first.flush();
  const events = [];
  const second = createDashboardAnalytics(config, 'google-oauth2|accountB', async (_url, options) => {
    events.push(...JSON.parse(options.body).batch);
    throw Error('simulated network failure');
  });
  second.view('A', 'tab:Home');
  await second.flush();
  await second.flush();
  assert.deepEqual(events.map(e => e.properties.distinct_id), ['google-oauth2|accountB']);
});
