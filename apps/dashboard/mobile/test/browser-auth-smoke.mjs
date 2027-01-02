import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import { previewEvent, fixtureRequest } from '../src/lib/browser/preview-fixtures.ts';
import { serveBrowserPreview } from '../scripts/serve-browser-preview.mjs';

const verified = process.argv.includes('--verified');
const badgeOnly = process.argv.includes('--alliance-badge-only');
let badgeDirection = 'outgoing';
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
    env: { ...process.env, EXPO_PUBLIC_LOVAT_BROWSER_APP_V2: verified ? '1' : '0', EXPO_PUBLIC_LOVAT_BROWSER_PREVIEW: '0', EXPO_PUBLIC_LOVAT_BROWSER_AUTH_ORIGIN: origin,
      EXPO_PUBLIC_LOVAT_BROWSER_AUTH0_DOMAIN: 'login.lovat.invalid', EXPO_PUBLIC_LOVAT_BROWSER_AUTH0_CLIENT_ID: 'synthetic-spa',
      EXPO_PUBLIC_LOVAT_BROWSER_AUTH0_AUDIENCE: api, EXPO_PUBLIC_LOVAT_API_BASE: api },
  });
  assert.equal(built.status, 0, 'authenticated web bundle must build');
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox'] });
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const calls = { authorize: 0, token: 0, profile: 0, logout: 0, oauthChallenges: 0, sessions: 0, bootstrap: 0, totals: 0, contact: 0, revoke: 0, unexpected: [] };
  let nonce;
  let manualOrder = [9902, 9903, 9904];
  const savedOrders = [];
  const matchListPath = '/v1/manager/matches/' + previewEvent.key;
  const catalogReads = [];
  let releaseOldCatalog;
  const oldCatalogGate = new Promise(resolve => { releaseOldCatalog = resolve; });
  let resumeProfile, resumeRegistration;
  const profileGate = new Promise(resolve => { resumeProfile = resolve; });
  const registrationGate = new Promise(resolve => { resumeRegistration = resolve; });
  let scheduleResponse = 'ok';
  let longSchedule = false;
  let matchRefreshGate;
  let sharedPredictionReads = 0;
  let unblockPrediction;
  const predictionGate = new Promise(resolve => { unblockPrediction = resolve; });
  const lookupCounts = { category: 0, breakdown: 0, notes: 0 };
  const lookupPaths = new Set([
    ...Object.keys(lookupCounts).map(kind => '/v1/analysis/' + kind + '/team/9901'),
    '/v1/analysis/overview/team/9901',
    ...['totalPoints', 'teleopPoints', 'autoPoints'].map(metric => '/v1/analysis/metric/' + metric + '/team/9901'),
    '/v1/analysis/tournament/' + previewEvent.key + '/record',
    '/v1/analysis/tournament/' + previewEvent.key + '/metric-rankings',
    '/v1/manager/workspace/forms',
  ]);
  const manualPath = '/v1/manager/mutablepicklists';
  const manualId = 'fixture-manual-picklist';
  const fixtureMatch = previewEvent.key + '_qm12';
  const notesPath = '/v1/manager/alliance-notes/' + fixtureMatch;
  let sharedNotes = { teams: [9901, 9902, 9903], notes: { '9901': 'Existing fixture strategy note' }, revision: 'note-r0' };
  const strategyPath = '/v1/manager/workspace/strategies';
  const fixturePlan = {
    id: 'match:' + fixtureMatch, eventId: previewEvent.key, matchKey: fixtureMatch, label: 'Qualification 12',
    private: false, participants: [9901, 9902, 9903, 9904, 9905, 9906], notes: {},
    boards: { auto: [] }, markers: { auto: [{ team: 9901, x: 0.99, y: 0.8 }] }, updatedAt: '',
  };
  let strategy = { id: fixturePlan.id, value: fixturePlan, revision: 'fixture-r0', deleted: false };
  const boardSaves = [];
  const flagWrites = [];
  let legacyFlagServer = true;
  let storedFlag = false;
  const boardWritePath = strategyPath + '/' + encodeURIComponent(fixturePlan.id);
  const shiftListPath = '/v1/manager/tournament/' + previewEvent.key + '/scoutershifts';
  const shiftWritePath = '/v1/manager/scoutershifts/fixture-shift';
  const initialShift = fixtureRequest(shiftListPath).value.data[0];
  let savedShift = initialShift;
  let shiftRangesGate;
  let releaseShiftRanges;
  const formPageReads = [];
  let pagedForms = false;
  let pagedFormName = 'Paged fixture form 41';
  let releaseNextForms;
  const nextFormsGate = new Promise(resolve => { releaseNextForms = resolve; });
  const shiftWrites = [];
  const cors = { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'Authorization, Content-Type, Auth0-Client, X-Lovat-Session, Idempotency-Key, If-Match',
    'access-control-allow-methods': 'GET,POST,PUT,OPTIONS' };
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
      if (verified) assert.equal(nonce, 'fixture-server-nonce');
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
    if (verified && url.origin === api && url.pathname.startsWith('/v2/app/')) {
      const path = url.pathname.slice('/v2/app'.length);
      const respond = data => route.fulfill({ status: 200, headers: cors, json: { data } });
      if (path === '/auth/challenges') {
        calls.oauthChallenges++;
        assert.equal(req.postDataJSON().clientId, 'synthetic-spa');
        return respond({ challengeId: 'fixture-challenge', nonce: 'fixture-server-nonce' });
      }
      assert.equal(req.headers().authorization, 'Bearer fixture-access-token');
      if (path === '/auth/sessions') {
        calls.sessions++;
        const body = req.postDataJSON();
        assert.equal(body.challengeId, 'fixture-challenge');
        assert.equal(body.installation.platform, 'web');
        assert.equal(JSON.parse(Buffer.from(body.idToken.split('.')[1], 'base64url')).nonce, 'fixture-server-nonce');
        return respond({ sessionToken: 'fixture-binding' });
      }
      assert.equal(req.headers()['x-lovat-session'], 'fixture-binding');
      if (path === '/auth/bootstrap') { calls.bootstrap++; return respond({ accountState: 'ready' }); }
      if (path === '/workspace') {
        calls.totals++;
        return respond({ teamNumber: 9901, season: 2026, stats: { reportsSubmitted: 321, matchesScouted: 76, eventsScouted: 2 } });
      }
      if (path === '/contact') {
        calls.contact++;
        assert.deepEqual(req.postDataJSON(), { subject: 'Fixture question', message: 'Synthetic contact test.' });
        assert.ok(req.headers()['idempotency-key']);
        return respond({ contactId: 'fixture-contact', status: 'accepted' });
      }
      if (path === '/auth/logout') { calls.revoke++; return respond({}); }
    }
    if (verified && url.origin === api && ['/v1/manager/settings/teamemail', '/v1/manager/users', '/v1/manager/apikey'].includes(url.pathname)) {
      return route.fulfill({ status: 200, headers: cors, json: url.pathname.endsWith('teamemail') ? 'fixture@example.invalid' : [] });
    }
    if (url.origin === api && url.pathname === '/v1/manager/picklists' && req.method() === 'GET') {
      return route.fulfill({ status: 200, headers: cors, json: [] });
    }
    if (url.origin === api && [manualPath, manualPath + '/' + manualId].includes(url.pathname)) {
      assert.equal(req.headers().authorization, 'Bearer fixture-access-token');
      const entry = { uuid: manualId, name: 'Fixture manual picks', teams: manualOrder };
      if (req.method() === 'GET') {
        return route.fulfill({ status: 200, headers: cors, json: url.pathname === manualPath ? [entry] : entry });
      }
      assert.equal(req.method(), 'PUT');
      assert.equal(url.pathname, manualPath + '/' + manualId);
      assert.equal(verified, true, 'read-only roles must not send any picklist writes');
      const body = req.postDataJSON();
      assert.deepEqual(body, { name: 'Fixture manual picks', teams: [9904, 9902, 9903] });
      savedOrders.push(body.teams);
      manualOrder = body.teams;
      return route.fulfill({ status: 200, headers: cors, json: { ...entry, teams: manualOrder } });
    }
    if (url.origin === api && url.pathname === '/v1/manager/scoutingalliance' && req.method() === 'GET') {
      assert.equal(verified, true, 'read-only accounts do not fetch alliance details');
      assert.equal(req.headers().authorization, 'Bearer fixture-access-token');
      assert.equal(url.searchParams.get('tournamentKey'), previewEvent.key);
      const { status, value } = fixtureRequest(url.pathname + url.search);
      if (badgeOnly) {
        const sample = { id: 'test-pending', allianceId: 'test-alliance', teamNumber: 9902, kind: 'request', direction: badgeDirection };
        return route.fulfill({ status, headers: cors, json: { ...value, data: { ...value.data, pending: [sample] } } });
      }
      return route.fulfill({ status, headers: cors, json: value });
    }
    if (url.origin === api && url.pathname === shiftListPath && req.method() === 'GET') {
      if (shiftRangesGate) await shiftRangesGate;
      return route.fulfill({ status: 200, headers: cors, json: { hash: 'fixture', data: [savedShift] } });
    }
    if (url.origin === api && url.pathname === shiftWritePath && req.method() === 'POST') {
      assert.equal(verified, true, 'read-only roles cannot edit shift assignments');
      const body = req.postDataJSON();
      assert.deepEqual(body, { startMatchOrdinalNumber: 11, endMatchOrdinalNumber: 14,
        team1: ['red-scout', 'preview-scout'], team2: [], team3: [], team4: ['long-blue-scout'], team5: [], team6: [] });
      shiftWrites.push(body);
      savedShift = { ...initialShift, team1: [...initialShift.team1, initialShift.team4[0]], team4: [initialShift.team4[1]] };
      return route.fulfill({ status: 200, headers: cors, json: savedShift });
    }
    if (url.origin === api && url.pathname === strategyPath && req.method() === 'GET') {
      return route.fulfill({ status: 200, headers: cors, json: { items: [strategy], nextSkip: null } });
    }
    if (url.origin === api && url.pathname === notesPath) {
      if (req.method() === 'PUT') {
        assert.equal(verified, true, 'analysts must not write notes');
        assert.equal(req.headers()['if-match'], JSON.stringify(sharedNotes.revision));
        assert.deepEqual(req.postDataJSON(), { team: 9901, body: 'Synthetic updated strategy note' });
        sharedNotes = { ...sharedNotes, revision: 'note-r1', notes: { '9901': 'Synthetic updated strategy note' } };
      }
      return route.fulfill({ status: 200, headers: cors, json: sharedNotes });
    }
    if (url.origin === api && url.pathname === boardWritePath && req.method() === 'PUT') {
      assert.equal(verified, true, 'read-only marker controls must not send any board writes');
      assert.equal(req.headers()['if-match'], JSON.stringify(strategy.revision));
      const key = req.headers()['idempotency-key'];
      assert.ok(key && !boardSaves.some(save => save.key === key));
      const body = req.postDataJSON();
      assert.equal(body.matchKey, fixtureMatch);
      assert.deepEqual(body.participants, fixturePlan.participants);
      assert.deepEqual(body.boards, { auto: [] });
      assert.equal(body.markers.auto.length, 6);
      boardSaves.push({ key, marker: body.markers.auto.find(marker => marker.team === 9901) });
      strategy = { ...strategy, value: body, revision: 'fixture-r' + boardSaves.length };
      return route.fulfill({ status: 200, headers: cors, json: strategy });
    }
    if (verified && url.origin === api && req.method() === 'GET' && url.pathname === '/v1/analysis/matchprediction'
      && url.searchParams.get('red1') === '9904' && url.searchParams.get('blue1') === '9901') {
      sharedPredictionReads++;
      await predictionGate;
    }
    if (verified && url.origin === api) {
      if (req.method() === "GET" && /^\/v1\/analysis\/notes\/team\/990[23]$/.test(url.pathname)) {
        return route.fulfill({ status: 200, headers: cors, json: [] });
      }
      const path = url.pathname;
      if (path === '/v1/manager/scouterreports') {
        return route.fulfill({ status: 200, headers: cors, json: Array.from({ length: 70 }, (_, i) => ({
          uuid: i === 0 ? 'fixture-report-flag' : 'response-' + i,
          reliability: i === 0 ? 'FLAGGED' : undefined,
          scouter: { name: i === 0 ? 'Fixture Scout' : 'Other Scout' },
          teamMatchData: { key: fixtureMatch + '_0', teamNumber: 9901, matchType: 'QUALIFICATION', matchNumber: i + 12 },
        })) });
      }
      if (path === '/v1/analysis/scoutreports/match/'  + fixtureMatch + '_0') {
        return route.fulfill({ status: 200, headers: cors, json: [{ uuid: 'fixture-report-flag', scouter: { name: 'Fixture Scout' } }] });
      }
      if (path === '/v1/analysis/metrics/scoutreport/fixture-report-flag') {
        return route.fulfill({ status: 200, headers: cors, json: { totalPoints: 1, hubShots: 1, totalFuelOutputted: 1, reliability: 'FLAGGED' } });
      }
      if (path === '/v1/manager/scoutreports/fixture-report-flag/flag') {
        return legacyFlagServer
          ? route.fulfill({ status: 404, headers: cors, json: { message: 'Optional flag read not installed' } })
          : route.fulfill({ status: 200, headers: cors, json: { flagged: storedFlag } });
      }
      if (path === '/v1/manager/scoutreports/fixture-report-flag') {
        return route.fulfill({ status: 200, headers: cors, json: {} });
      }
      if (path === '/v1/manager/scoutreports/setflag/fixture-report-flag') {
        assert.equal(req.method(), 'POST');
        const flagged = url.searchParams.get('flag') === 'true';
        flagWrites.push(flagged);
        storedFlag = flagged;
        return route.fulfill({ status: 200, headers: cors, json: { flagged } });
      }
    }
    if (pagedForms && url.origin === api && req.method() === 'GET' && url.pathname === '/v1/manager/workspace/forms') {
      const skip = Number(url.searchParams.get('skip'));
      formPageReads.push(skip);
      const first = fixtureRequest(url.pathname).value.items[0];
      const row = i => ({ ...first, id: 'paged-form-' + i,
        value: { ...first.value, id: 'paged-form-' + i, name: i === 41 ? pagedFormName : 'Paged fixture form ' + i } });
      if (skip === 0) return route.fulfill({ status: 200, headers: cors,
        json: { items: Array.from({ length: 40 }, (_, i) => row(i + 1)), nextSkip: 40 } });
      assert.equal(skip, 40);
      await nextFormsGate;
      return route.fulfill({ status: 200, headers: cors, json: { items: [row(40), row(41)], nextSkip: null } });
    }
    if (pagedForms && url.origin === api && url.pathname === '/v1/manager/workspace/forms/paged-form-41') {
      const first = fixtureRequest('/v1/manager/workspace/forms').value.items[0];
      if (req.method() === 'PUT') {
        const next = req.postDataJSON();
        assert.equal(next.id, 'paged-form-41');
        pagedFormName = next.name;
        return route.fulfill({ status: 200, headers: cors, json: {
          ...first, id: next.id, value: next, revision: 'fixture-form-renamed',
        } });
      }
      assert.equal(req.method(), 'GET');
      return route.fulfill({ status: 200, headers: cors, json: {
        ...first, id: 'paged-form-41', value: { ...first.value, id: 'paged-form-41', name: pagedFormName },
      } });
    }
    if (url.origin === api && req.method() === 'GET' && lookupPaths.has(url.pathname)) {
      const kind = url.pathname.split('/')[3];
      if (Object.hasOwn(lookupCounts, kind)) lookupCounts[kind]++;
      const response = kind === 'breakdown' ? { status: 200, value: {} } : fixtureRequest(url.pathname + url.search);
      return route.fulfill({ status: response.status, headers: cors, json: response.value });
    }
    if (url.origin === api && url.pathname === matchListPath && req.method() === 'GET' && scheduleResponse !== 'ok') {
      if (scheduleResponse === 'offline') return route.abort('internetdisconnected');
      return route.fulfill({ status: 403, headers: cors, json: { message: 'Fixture schedule access denied.' } });
    }
    if (url.origin === api && req.method() === 'GET' && [
      '/v1/manager/tournament/' + previewEvent.key + '/teams',
      '/v1/manager/tournament/' + previewEvent.key + '/rankedTeams',
      '/v1/manager/matches/' + previewEvent.key,
      '/v1/manager/scoutershift/scouters',
      '/v1/analysis/matchprediction',
      '/v1/analysis/qualrankingprediction',
    ].includes(url.pathname)) {
      const response = fixtureRequest(url.pathname + url.search);
      const rows = response.value;
      if (url.pathname === matchListPath && matchRefreshGate) await matchRefreshGate;
      const value = longSchedule && url.pathname === matchListPath
        ? [...rows, ...Array.from({ length: 96 }, (_, index) => ({ ...rows[2], matchNumber: index + 15 }))]
        : rows;
      return route.fulfill({ status: response.status, headers: cors, json: value });
    }
    if (url.origin === api && url.pathname === '/v1/manager/tournaments' && req.method() === 'GET') {
      const filter = url.searchParams.get('filter') ?? '';
      const skip = Number(url.searchParams.get('skip') ?? 0);
      catalogReads.push([filter, skip]);
      if (filter === 'old') await oldCatalogGate;
      const row = filter === 'old' ? { ...previewEvent, name: 'Outdated catalog result' } :
        skip ? { ...previewEvent, name: 'Catalog page two' } : previewEvent;
      return route.fulfill({ status: 200, headers: cors, json: { tournaments: [row], count: filter ? 1 : 41 } });
    }
    if (url.origin === api && url.pathname === '/v1/manager/profile') {
      calls.profile++;
      await profileGate;
      assert.equal(req.headers().authorization, 'Bearer fixture-access-token');
      assert.equal(req.headers()['x-lovat-error-format'], undefined);
      return route.fulfill({ status: 200, headers: cors, json: { id: 'fixture-profile', username: 'Browser Tester',
        email: 'fixture@example.invalid', role: verified ? 'SCOUTING_LEAD' : 'ANALYST', team: { team: { number: 9901, name: 'Sample Team' } } } });
    }
    if (url.origin === api && url.pathname === '/v1/manager/registeredteams/9901/registrationstatus') {
      await registrationGate;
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
  await page.addInitScript(({ origin, event }) => {
    // An older saved selection may not have initialized favorites yet.
    if (location.origin === origin) localStorage.setItem('lovat.dashboard.preferences:fixture-profile', JSON.stringify({ event }));
  }, { origin, event: previewEvent });
  await page.goto(origin);
  const profileRequest = page.waitForRequest(req => req.url() === api + '/v1/manager/profile');
  const cover = page.getByTestId('dashboard-cold-launch');
  try {
    await page.getByText('Sign in', { exact: true }).click();
    await profileRequest;
    const mountedCover = await cover.elementHandle();
    const logo = cover.getByTestId('dashboard-cold-wordmark');
    await logo.waitFor();
    const center = await logo.boundingBox();
    const viewport = await page.evaluate(() => ({ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }));
    assert.deepEqual(await cover.boundingBox(), viewport, 'the cover fills the window, not the safe area');
    assert.ok(center && Math.abs(center.x + center.width / 2 - viewport.width / 2) < 1 &&
      Math.abs(center.y + center.height / 2 - viewport.height / 2) < 1, 'the logo is centered in the full window');
    const registrationRequest = page.waitForRequest(req => req.url() === api + '/v1/manager/registeredteams/9901/registrationstatus');
    resumeProfile();
    await registrationRequest;
    assert.equal(await cover.evaluate((el, old) => el === old, mountedCover), true, 'the same cover survives the profile-to-onboarding transition');
    assert.deepEqual(await logo.boundingBox(), center);
  } finally { resumeProfile(); resumeRegistration(); }
  await cover.waitFor({ state: 'detached' });
  await page.waitForFunction(() => !window.location.search);
  await page.getByRole('button', { name: 'Lovat home' }).waitFor({ timeout: 8000 }).catch(async error => {
      console.error(JSON.stringify({ calls, screen: (await page.locator('body').innerText()).slice(0, 500) }));
      throw error;
    });
  await page.getByTestId('dashboard-home').getByRole('button', { name: 'Qualification 13 NEXT SCHEDULED MATCH', exact: true }).waitFor();
  assert.equal(calls.authorize, 1);
  assert.equal(calls.token, 1);
  assert.ok(calls.profile > 0);
  assert.deepEqual(calls.unexpected, []);
  const browserStorage = await page.evaluate(() => [...Object.values(localStorage), ...Object.values(sessionStorage)].join(' '));
  assert.equal(browserStorage.includes('fixture-access-token'), false);
  async function checkReportFlags() {
    const scheduleLink = page.getByRole('button', { name: 'Match schedule', exact: true });
    if (!await scheduleLink.isVisible()) await page.getByRole('button', { name: /^Home/ }).first().click();
    await scheduleLink.click();
    await page.getByRole('textbox', { name: 'Search matches' }).fill('Qualification 12');
    await page.getByRole('button', { name: 'Qualification 12 SCOUTED', exact: true }).click();
    await page.getByRole('button', { name: 'Fixture Scout', exact: true }).click();
    const flagButton = page.getByTestId('report-flag');
    await page.getByRole('button', { name: 'Set report flag', exact: true }).click();
    assert.deepEqual(flagWrites, [], 'unknown flag status alone must not default to a write');
    await page.getByRole('button', { name: 'Flag report', exact: true }).click();
    await flagButton.and(page.getByRole('button', { name: 'Remove flag', exact: true })).waitFor();
    assert.equal(await page.getByText(/flagged and excluded from team analysis/).count(), 0);
    const cloth = flagButton.getByTestId('report-flag-glyph').locator('path').first();
    const filled = await cloth.getAttribute('fill');
    assert.ok(filled && filled !== 'none', 'a confirmed flag fills the glyph');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Fixture Scout', exact: true }).click();
    await flagButton.and(page.getByRole('button', { name: 'Remove flag', exact: true })).click();
    await flagButton.and(page.getByRole('button', { name: 'Flag report', exact: true })).waitFor();
    assert.equal(await cloth.getAttribute('fill'), 'none');
    assert.deepEqual(flagWrites, [true, false], 'legacy reads do not prevent confirming or clearing a flag');

    await page.getByRole('button', { name: 'Back', exact: true }).click();
    legacyFlagServer = false;
    storedFlag = true; // Another client changed the saved vote.
    await page.getByRole('button', { name: 'Fixture Scout', exact: true }).click();
    await flagButton.and(page.getByRole('button', { name: 'Remove flag', exact: true })).waitFor();
    assert.deepEqual(flagWrites, [true, false], 'reading the saved vote never writes it');
    const scoutingSchedule = page.getByRole('button', { name: 'Schedule', exact: true });
    if (!await scoutingSchedule.isVisible()) await page.getByRole('button', { name: 'Scouting', exact: true }).click();
    await scoutingSchedule.click();
    await page.getByRole('tab', { name: 'Responses', exact: true }).click();
    const search = page.getByRole('textbox', { name: 'Search responses' });
    await search.waitFor();
    const title = page.getByTestId('row-title-with-accessory').filter({ hasText: '9901 (R1) in QM12' });
    await title.getByRole('img', { name: 'Flagged for team analysis' }).waitFor();
    const searchY = (await search.boundingBox()).y;
    const list = page.getByTestId('scouting-responses-list');
    // The virtualized list may still be measuring its first batch of rows.
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-testid="scouting-responses-list"]');
      return el && el.scrollHeight - el.clientHeight >= 300;
    });
    const scrollBounds = await list.evaluate(el => [el.clientHeight, el.scrollHeight]);
    assert.ok(scrollBounds[1] > scrollBounds[0], 'Responses must overflow inside its own list: ' + scrollBounds);
    await list.hover();
    await page.mouse.wheel(0, 600);
    await page.waitForFunction(() => document.querySelector('[data-testid="scouting-responses-list"]').scrollTop >= 300);
    assert.equal((await search.boundingBox()).y, searchY, 'Responses search stays pinned while reports scroll');
    await search.fill('Fixture Scout');
    await title.waitFor();
  }
  async function checkHomeForecast() {
    const home = page.getByTestId('dashboard-home');
    // The Home card starts the forecast; opening Match Detail shares the in-flight request.
    try {
      await home.getByTestId('dashboard-match-card').filter({ hasText: 'Qualification 13' }).getByLabel('Loading prediction…', { exact: true }).waitFor();
      await home.getByRole('button', { name: /Qualification 13 NEXT SCHEDULED MATCH/ }).click();
      await page.getByTestId('match-scorebug-scheduled').waitFor();
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    } finally { unblockPrediction(); }
    await page.getByTestId('match-scorebug-scheduled').getByLabel('Red predicted score: 138', { exact: true }).waitFor();
    assert.equal(sharedPredictionReads, 1, 'Home and Match Detail share one in-flight forecast');
    await page.getByRole('button', { name: 'Back', exact: true }).last().click();
  }
  if (badgeOnly) {
    assert.ok(verified, 'alliance badge fixture requires --verified');
    await page.setViewportSize({ width: 393, height: 852 });
    const dot = page.getByTestId('scouting-alliance-pending-dot');
    const request = page.waitForResponse(response => new URL(response.url()).pathname === '/v1/manager/scoutingalliance');
    await page.getByRole('tab', { name: 'Scouting', exact: true }).click();
    await request;
    await page.getByRole('button', { name: 'Scouting alliance', exact: true }).waitFor();
    await dot.waitFor({ state: 'detached' });
    badgeDirection = 'incoming';
    await page.getByRole('button', { name: 'Scouting alliance', exact: true }).click();
    await page.getByRole('button', { name: 'Approve request', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Back', exact: true }).last().click();
    await dot.waitFor();
    await page.getByRole('button', { name: 'Scouting alliance, pending requests or invites', exact: true }).waitFor();
    console.log('Verified outgoing requests are unbadged and incoming requests show a red dot.');
  } else if (process.argv.includes('--home-cards-only')) {
    assert.ok(verified, 'Home forecast fixture requires --verified');
    await checkHomeForecast();
    console.log('Verified Home and Match Detail share one in-flight forecast.');
  } else if (process.argv.includes('--report-flags-only')) {
    assert.ok(verified, 'flag fixture requires --verified');
    await checkReportFlags();
    console.log('Verified report flag writes, authoritative reads and sticky Responses search.');
  } else {
  if (verified) {
    const home = page.getByTestId('dashboard-home');
    await page.setViewportSize({ width: 393, height: 852 });
    const startingReads = catalogReads.length;
    await home.getByRole('button', { name: 'Choose tournament' }).click();
    const tournamentSearch = page.getByRole('textbox', { name: 'Search tournaments' });
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByText('Catalog page two', { exact: true }).waitFor();
    await tournamentSearch.pressSequentially('2026casnf', { delay: 20 });
    await page.getByRole('button', { name: /Preview Invitational/ }).waitFor();
    await tournamentSearch.fill(' 2026casnf ');
    await page.getByRole('button', { name: /Preview Invitational/ }).waitFor();
    const oldRequest = page.waitForRequest(req => new URL(req.url()).searchParams.get('filter') === 'old');
    await tournamentSearch.fill('old');
    await oldRequest;
    assert.equal(await page.getByRole('button', { name: /Preview Invitational/ }).count(), 0);
    await tournamentSearch.fill('2026casnf');
    await page.getByRole('button', { name: /Preview Invitational/ }).waitFor();
    releaseOldCatalog();
    assert.deepEqual(catalogReads.slice(startingReads), [['', 0], ['', 40], ['2026casnf', 0], ['old', 0], ['2026casnf', 0]]);
    await page.getByRole('button', { name: /Preview Invitational/ }).click();
    await home.getByRole('button', { name: 'Choose tournament' }).waitFor();
    assert.equal(await page.getByText('Outdated catalog result', { exact: true }).count(), 0);
    await page.setViewportSize({ width: 1280, height: 900 });
    await checkHomeForecast();
    await home.getByRole('button', { name: '9901, Demo Highlanders', exact: true }).first().click();
    await page.getByRole('tab', { name: 'Data', exact: true }).click();
    await page.getByRole('button', { name: /20.*Total/ }).waitFor();
    assert.deepEqual(lookupCounts, { category: 1, breakdown: 0, notes: 0 });
    await page.getByRole('tab', { name: 'Breakdowns' }).click();
    await page.getByTestId('team-lookup-empty-data').getByText('No data for this team', { exact: true }).waitFor();
    assert.deepEqual(lookupCounts, { category: 1, breakdown: 1, notes: 0 });
    await page.getByRole('tab', { name: 'Notes' }).click();
    await page.getByText('Fixture red alliance note', { exact: true }).waitFor();
    assert.deepEqual(lookupCounts, { category: 1, breakdown: 1, notes: 1 });
    await page.getByRole('button', { name: 'Lovat Match Scouting', exact: true }).click();
    await page.getByRole('button', { name: /Sample pit scouting/ }).click();
    await page.getByRole('tab', { name: 'Overview', exact: true }).click();
    await page.getByRole('tab', { name: 'Data', exact: true }).click();
    await page.getByRole('button', { name: 'Sample pit scouting (No reports)', exact: true }).waitFor();
    assert.deepEqual(lookupCounts, { category: 1, breakdown: 1, notes: 1 });
    await page.getByRole('button', { name: 'Back', exact: true }).last().click();
    const scheduleLink = page.getByRole('button', { name: 'Match schedule', exact: true });
    if (!await scheduleLink.isVisible()) await page.getByRole('button', { name: /^Home/ }).first().click();
    await scheduleLink.click();
    const fresh = page.getByRole('button', { name: 'Qualification 12 SCOUTED', exact: true });
    await fresh.waitFor();
    await page.setViewportSize({ width: 393, height: 852 });
    const refresh = page.getByRole('button', { name: 'Refresh match schedule', exact: true });
    scheduleResponse = 'offline';
    await refresh.click();
    const staleWarning = page.getByText('Couldn’t refresh. Showing the last loaded schedule.', { exact: true });
    await staleWarning.waitFor();
    const cached = page.getByRole('button', { name: 'Qualification 12 COMPLETED', exact: true });
    await cached.waitFor();
    assert.equal(await fresh.count(), 0, 'cached schedules do not imply scouted status');
    assert.equal(await page.getByRole('button', { name: /Sample Scout/ }).count(), 0, 'cached schedules omit scout identities');
    scheduleResponse = 'ok';
    await page.getByRole('button', { name: 'Retry schedule', exact: true }).click();
    await fresh.waitFor();
    await staleWarning.waitFor({ state: 'hidden' });
    scheduleResponse = 'denied';
    await refresh.click();
    await page.getByText('Fixture schedule access denied.', { exact: true }).filter({ visible: true }).waitFor();
    assert.equal(await cached.count(), 0);
    assert.equal(await fresh.count(), 0);
    assert.equal(await staleWarning.count(), 0);
    scheduleResponse = 'ok';
    await refresh.click();
    await fresh.waitFor();

    longSchedule = true;
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    let releaseRefresh;
    matchRefreshGate = new Promise(resolve => { releaseRefresh = resolve; });
    try {
      await refresh.click();
      const spinning = refresh.getByTestId('spinning-reload-icon');
      await spinning.waitFor();
      const start = await spinning.evaluate(el => getComputedStyle(el).transform);
      await page.waitForFunction(initial =>
        getComputedStyle(document.querySelector('[data-testid="spinning-reload-icon"]')).transform !== initial, start);
      assert.equal(await refresh.isDisabled(), true);
    } finally {
      releaseRefresh();
      matchRefreshGate = undefined;
    }
    await refresh.getByTestId('spinning-reload-icon').waitFor({ state: 'detached' });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    console.log('Verified the refresh glyph rotates during the request and stops on completion.');
    const scheduleList = page.getByTestId('match-schedule-list');
    const search = page.getByRole('textbox', { name: 'Search matches' });
    const qualifiers = scheduleList.getByRole('button', { name: /Qualification \d+ (UPCOMING|SCOUTED)/ });
    await scheduleList.getByRole('button', { name: 'Qualification 15 UPCOMING', exact: true }).waitFor();
    const mountedQualifiers = await qualifiers.count();
    assert.ok(mountedQualifiers < 30, 'the 100-qualifier schedule mounts only a bounded window');
    console.log(`Long match schedule mounted ${mountedQualifiers}/100 qualifying cards on initial view.`);
    assert.equal(await scheduleList.getByRole('button', { name: 'Qualification 110 UPCOMING', exact: true }).count(), 0);
    await page.getByRole('tab', { name: 'Eliminations', exact: true }).click();
    await scheduleList.getByRole('button', { name: 'Elimination 1 UPCOMING', exact: true }).waitFor();
    assert.equal(await qualifiers.count(), 0);
    await page.getByRole('tab', { name: 'Qualifiers', exact: true }).click();
    await fresh.waitFor();
    await scheduleList.hover();
    await page.mouse.wheel(0, 1900);
    await scheduleList.getByRole('button', { name: 'Qualification 26 UPCOMING', exact: true }).waitFor();
    assert.equal(await search.isVisible(), true, 'search stays visible while the match list scrolls');
    await search.fill('Qualification 110');
    await scheduleList.getByRole('button', { name: 'Qualification 110 UPCOMING', exact: true }).click({ trial: true });
    assert.equal(await qualifiers.count(), 1, 'search includes rows outside the mounted window');
    await page.getByRole('button', { name: 'Clear search', exact: true }).click();
    await fresh.waitFor();
    longSchedule = false;
    await refresh.click();
    await scheduleList.getByRole('button', { name: 'Qualification 15 UPCOMING', exact: true }).waitFor({ state: 'detached' });

    scheduleResponse = 'offline';
    await refresh.click();
    await staleWarning.waitFor();
    await page.getByRole('button', { name: 'Back', exact: true }).last().click();
    await page.getByRole('tab', { name: 'Scouting', exact: true }).click();
    await page.getByText('Scouting coverage needs a fresh schedule.', { exact: true }).waitFor();
    const coverage = page.getByTestId('scouting-coverage-list');
    const coverageMatch = coverage.getByRole('button', { name: 'Qualification 12', exact: true });
    assert.equal(await coverageMatch.count(), 0, 'stale schedules must not render coverage rows');
    scheduleResponse = 'ok';
    longSchedule = true;
    shiftRangesGate = new Promise(resolve => { releaseShiftRanges = resolve; });
    try {
      await page.getByRole('button', { name: 'Retry schedule', exact: true }).click();
      await coverageMatch.waitFor({ timeout: 8000 });
      const manage = page.getByRole('button', { name: 'Manage assignments', exact: true });
      await manage.waitFor();
      assert.equal(await manage.textContent(), 'Manage assignments', 'keep the original text button');
      const button = await manage.boundingBox();
      const grid = await coverage.getByTestId(/^scouting-coverage-row-/).filter({ has: page.getByRole('button', { name: 'Qualification 12', exact: true }) }).boundingBox();
      const dock = await page.getByRole('tab', { name: 'Scouting', exact: true }).boundingBox();
      assert.ok(button && grid && dock);
      assert.ok(Math.abs(grid.x + grid.width / 2 - button.x - button.width / 2) <= 2, 'footer and coverage matrix are centered');
      assert.ok(dock.y - (button.y + button.height) >= 8, 'leave a gap above the tab bar');
    } finally { releaseShiftRanges(); shiftRangesGate = undefined; }
    const last = coverage.getByRole('button', { name: 'Qualification 110', exact: true });
    assert.equal(await last.count(), 0, 'the last match is not mounted at the top');
    const mountedStations = await coverage.getByTestId(/-[RB][1-3]$/).count();
    assert.ok(mountedStations > 0 && mountedStations < 300, 'only a bounded window of 600 qualifying stations mounts');
    console.log(`Long scouting matrix mounted ${mountedStations}/600 qualifying station cells on initial view.`);
    await coverageMatch.click();
    await page.getByTestId('scouting-focus-match-card').getByRole('heading', { name: 'Qualification 12', exact: true }).waitFor();
    await page.getByText('Sample Scout', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Dismiss match focus', exact: true }).click({ position: { x: 8, y: 8 } });
    await page.getByRole('heading', { name: 'Qualification 12', exact: true }).waitFor({ state: 'hidden' });
    await coverage.hover();
    // Native virtualized lists extend the measured canvas as more rows mount.
    for (let step = 0; step < 18 && !await last.count(); step++) {
      const prior = await coverage.evaluate(el => ({ top: el.scrollTop, height: el.scrollHeight }));
      await page.mouse.wheel(0, 400);
      await page.waitForFunction(previous => {
        const list = document.querySelector('[data-testid="scouting-coverage-list"]');
        return list && (list.scrollTop > previous.top || list.scrollHeight > previous.height ||
          list.querySelector('[aria-label="Qualification 110"]'));
      }, prior, { timeout: 5000 });
    }
    await last.click();
    await page.getByRole('heading', { name: 'Qualification 110', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Dismiss match focus', exact: true }).click({ position: { x: 8, y: 8 } });
    await page.getByRole('heading', { name: 'Qualification 110', exact: true }).waitFor({ state: 'hidden' });
    longSchedule = false;
    await page.setViewportSize({ width: 1280, height: 900 });
    pagedForms = true;
    try {
      const formsLibrary = page.getByRole('button', { name: 'Forms library', exact: true });
      if (!await formsLibrary.isVisible()) await page.getByRole('button', { name: /^Forms/ }).first().click();
      await formsLibrary.click();
      const list = page.getByTestId('forms-library-list');
      await list.getByRole('button', { name: /^Paged fixture form 1 Created by/ }).waitFor();
      assert.deepEqual(formPageReads, [0], 'first screen renders without fetching later pages');
      const next = page.waitForRequest(req => new URL(req.url()).pathname === '/v1/manager/workspace/forms' &&
        new URL(req.url()).searchParams.get('skip') === '40');
      for (let i = 0; i < 10 && formPageReads.length < 2; i++) {
        await list.evaluate(element => new Promise(done => {
          element.scrollTo(0, element.scrollHeight);
          requestAnimationFrame(() => requestAnimationFrame(done));
        }));
      }
      // Verify the accessible fallback if the browser didn't deliver a native end-of-list event.
      if (formPageReads.length < 2) await list.getByRole('button', { name: 'Load more forms', exact: true }).click();
      await next;
      releaseNextForms();
      await list.getByRole('button', { name: /^Paged fixture form 41 Created by/ }).scrollIntoViewIfNeeded();
      assert.deepEqual(formPageReads, [0, 40], 'only one next-page request');
      assert.equal(await list.getByRole('button', { name: /^Paged fixture form 40 Created by/ }).count(), 1);
      const lastForm = list.getByRole('button', { name: /^Paged fixture form 41 Created by/ });
      const previousScroll = await list.evaluate(element => element.scrollTop);
      assert(previousScroll > 0, 'fixture is scrolled onto the second page');
      await lastForm.click();
      await page.getByText('Paged fixture form 41', { exact: true }).last().waitFor();
      await page.getByRole('button', { name: 'Back', exact: true }).click();
      await lastForm.waitFor({ timeout: 3000 });
      assert.deepEqual(formPageReads, [0, 40], 'going back does not re-request the catalog');
      assert(Math.abs(await list.evaluate(element => element.scrollTop) - previousScroll) < 32,
        'going back keeps the Forms scroll position');

      await lastForm.click();
      await page.getByRole('button', { name: 'Form settings', exact: true }).click();
      await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Renamed paged fixture');
      await page.getByRole('button', { name: 'Save changes', exact: true }).click();
      await page.getByText('Renamed paged fixture', { exact: true }).last().waitFor();
      await page.getByRole('button', { name: 'Back', exact: true }).click();
      await list.getByRole('button', { name: /^Paged fixture form 1 Created by/ }).waitFor();
      assert.deepEqual(formPageReads, [0, 40, 0], 'a confirmed write invalidates the list, not an ordinary back');
      await page.getByPlaceholder('Search forms').fill('Renamed paged fixture');
      await list.getByRole('button', { name: /^Renamed paged fixture Created by/ }).waitFor();
      assert.deepEqual(formPageReads, [0, 40, 0, 40], 'search still covers later pages after a write');

      pagedFormName = 'Remote fixture edit';
      await page.getByPlaceholder('Search forms').fill('Remote fixture edit');
      await page.getByRole('button', { name: 'Refresh forms', exact: true }).click();
      await list.getByRole('button', { name: /^Remote fixture edit Created by/ }).waitFor();
      assert.deepEqual(formPageReads, [0, 40, 0, 40, 0, 40], 'manual refresh sees edits made outside this session');
    } finally { releaseNextForms(); pagedForms = false; }
  }
  const openManualList = async () => {
    await page.getByRole('button', { name: /^Picklists/ }).first().click();
    await page.getByRole('button', { name: 'Picklists', exact: true }).last().click();
    await page.getByText('Fixture manual picks', { exact: true }).click();
  };
  await openManualList();
  const table = page.getByRole('table', { name: 'Picklist rankings' });
  await table.waitFor();
  const numbers = async () => (await table.getByRole('rowheader').locator('strong').allTextContents()).map(Number);
  assert.deepEqual(await numbers(), [9902, 9903, 9904]);
  const saveOrder = page.getByRole('button', { name: 'Save order', exact: true });
  if (verified) {
    await page.setViewportSize({ width: 393, height: 852 });
    const dragHandle = page.getByLabel('Reorder team 9902', { exact: true });
    await dragHandle.waitFor();
    const touch = await context.newCDPSession(page);
    const gesture = async (delta) => {
      const box = await dragHandle.boundingBox();
      const x = Math.round(box.x + box.width / 2);
      const y = Math.round(box.y + box.height / 2);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      if (delta) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + delta }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await gesture(0);
    assert.equal(await saveOrder.isDisabled(), true, 'holding a reorder handle is not an edit');
    await gesture(62);
    assert.equal(await saveOrder.isEnabled(), true, 'a phone-width touch drag changes the order');
    await gesture(-62);
    assert.equal(await saveOrder.isDisabled(), true, 'reversing the touch drag restores the saved order');
    await touch.detach();
    await page.setViewportSize({ width: 1280, height: 900 });
    await table.waitFor();
    const up = number => table.getByRole('button', { name: 'Move ' + number + ' up', exact: true });
    const down = number => table.getByRole('button', { name: 'Move ' + number + ' down', exact: true });
    assert.equal(await up(9902).isDisabled(), true);
    assert.equal(await down(9904).isDisabled(), true);
    assert.equal(await saveOrder.isDisabled(), true);

    await page.getByRole('button', { name: 'Picklist settings', exact: true }).click();
    await page.getByText('Search teams', { exact: true }).click();
    const search = page.getByRole('textbox', { name: 'Search teams', exact: true });
    await search.fill('9904');
    await up(9902).waitFor({ state: 'hidden' });
    assert.deepEqual(await numbers(), [9904]);
    assert.equal(await up(9904).isDisabled(), true);
    assert.equal(await down(9904).isDisabled(), true);
    assert.equal(await saveOrder.isDisabled(), true);
    await search.clear();
    await up(9902).waitFor();

    const team9904 = table.getByRole('button', { name: /^9904(?: |$)/ });
    await team9904.press('Alt+ArrowUp');
    assert.deepEqual(await numbers(), [9902, 9904, 9903]);
    await down(9904).click();
    assert.deepEqual(await numbers(), [9902, 9903, 9904]);
    assert.equal(await saveOrder.isDisabled(), true, 'returning to the saved order disables Save');
    assert.deepEqual(savedOrders, []);
    await table.getByTitle('Drag team 9904 to reorder').dragTo(table.getByRole('row', { name: /9902/ }), {
      targetPosition: { x: 10, y: 10 },
    });
    assert.deepEqual(await numbers(), [9904, 9902, 9903]);
    assert.equal(await up(9904).isDisabled(), true);
    assert.deepEqual(savedOrders, [], 'moving rows must update only the draft');
    const put = page.waitForResponse(response => new URL(response.url()).pathname === manualPath + '/' + manualId && response.request().method() === 'PUT');
    await saveOrder.click();
    assert.equal((await put).status(), 200);
    await page.getByText('Order saved', { exact: true }).waitFor();
    assert.deepEqual(savedOrders, [[9904, 9902, 9903]]);
    await page.getByRole('button', { name: 'Back', exact: true }).last().click();
    await page.getByText('Fixture manual picks', { exact: true }).click();
    await saveOrder.waitFor();
    assert.deepEqual(await numbers(), [9904, 9902, 9903], 'server-confirmed order survives reopening');
    assert.equal(await saveOrder.isDisabled(), true);
  } else {
    assert.equal(await table.getByRole('columnheader', { name: 'Move', exact: true }).count(), 0);
    assert.equal(await saveOrder.count(), 0);
    await table.getByRole('button', { name: /^9904(?: |$)/ }).press('Alt+ArrowUp');
    assert.deepEqual(await numbers(), [9902, 9903, 9904]);
    assert.deepEqual(savedOrders, []);
  }
  await page.getByRole('button', { name: /^Strategy/ }).first().click();
  await page.getByRole('button', { name: 'Match plans', exact: true }).last().click();
  await page.getByRole('button', { name: /^Qualification 12/ }).click();
  await page.getByRole('tab', { name: 'Notes', exact: true }).click();
  await page.getByText('Existing fixture strategy note', { exact: true }).waitFor();
  const editNote = page.getByRole('button', { name: /^9901 Demo Highlanders/ }).last();
  if (verified) {
    await editNote.click();
    await page.getByRole('textbox', { name: 'Notes', exact: true }).fill('Synthetic updated strategy note');
    const noteWrite = page.waitForResponse(response =>
      new URL(response.url()).pathname === notesPath && response.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Save Note', exact: true }).click();
    assert.equal((await noteWrite).status(), 200);
    const toast = page.getByTestId('dashboard-toast').filter({ visible: true });
    await toast.getByText('Note saved', { exact: true }).waitFor();
    assert.ok((await toast.getByText('Note saved', { exact: true }).evaluate(el => el.parentElement.getBoundingClientRect().width)) <= 360);
    await page.getByText('Synthetic updated strategy note', { exact: true }).waitFor();
    assert.equal(sharedNotes.revision, 'note-r1');
  } else {
    assert.equal(await editNote.count(), 0);
  }
  await page.getByRole('tab', { name: 'Whiteboards', exact: true }).click();
  await page.getByRole('button', { name: 'Auto whiteboard', exact: true }).click();
  if (verified) {
    const marker = page.getByRole('group', { name: 'Move team 9901', exact: true });
    await marker.waitFor();
    assert.equal(await marker.getAttribute('aria-keyshortcuts'), 'ArrowLeft ArrowRight ArrowUp ArrowDown');
    const initial = await marker.evaluate(el => el.parentElement.style.left);
    const waitForBoardSave = () => page.waitForResponse(response =>
      new URL(response.url()).pathname === boardWritePath && response.request().method() === 'PUT');
    const moved = waitForBoardSave();
    await marker.press('ArrowRight');
    assert.equal((await moved).status(), 200);
    assert.deepEqual(boardSaves[0].marker, { team: 9901, x: 1, y: 0.8 });
    const after = await marker.evaluate(el => el.parentElement.style.left);
    assert.notEqual(after, initial);
    assert.equal(await marker.evaluate(el => document.activeElement === el), true);
    await marker.press('ArrowRight'); // A no-op at the boundary must not queue a write.
    const undone = waitForBoardSave();
    await page.getByText('Undo', { exact: true }).click();
    assert.equal((await undone).status(), 200);
    assert.deepEqual(boardSaves.map(save => save.marker), [
      { team: 9901, x: 1, y: 0.8 }, { team: 9901, x: 0.99, y: 0.8 },
    ]);
    assert.equal(await marker.evaluate(el => el.parentElement.style.left), initial);
    await page.getByRole('button', { name: 'Exit whiteboard', exact: true }).click();
    await page.getByRole('tab', { name: 'Whiteboards', exact: true }).waitFor();
    const strategyOverview = page.getByRole('button', { name: 'Strategy overview', exact: true });
    if (!await strategyOverview.isVisible()) await page.getByRole('button', { name: /^Strategy/ }).first().click();
    await strategyOverview.click();
    await page.getByRole('button', { name: 'Quick Whiteboard', exact: true }).click();
    const field = page.getByTestId('whiteboard-drawing-area');
    const bounds = await field.boundingBox();
    assert.ok(bounds);
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width / 2 + 20, bounds.y + bounds.height / 2 + 20, { steps: 4 });
    await page.mouse.up();
    const undo = page.getByRole('button', { name: 'Undo', exact: true });
    assert.equal(await undo.isEnabled(), true, 'drawing still updates quick board history');
    await undo.click();
    assert.equal(await undo.isDisabled(), true);
    await page.getByRole('button', { name: 'Exit whiteboard', exact: true }).click();
    assert.equal(boardSaves.length, 2, 'quick whiteboards never persist');
  } else {
    await page.getByRole('img', { name: 'Team 9901', exact: true }).waitFor();
    assert.equal(await page.getByRole('group', { name: 'Move team 9901', exact: true }).count(), 0);
    assert.equal(boardSaves.length, 0);
    await page.getByRole('button', { name: 'Exit whiteboard', exact: true }).click();
  }
  const shiftsLink = page.getByRole('button', { name: 'Shifts', exact: true });
  if (!await shiftsLink.isVisible()) await page.getByRole('button', { name: /^Scouting/ }).first().click();
  if (verified) {
    await shiftsLink.click();
    await page.getByRole('button', { name: /Matches 11–14/ }).click();
    await page.getByTestId('shift-station-3').getByRole('button', { name: 'Move Sample Scout', exact: true }).press('Enter');
    await page.getByRole('button', { name: 'Red 1', exact: true }).click();
    await page.getByTestId('shift-station-0').getByRole('button', { name: 'Move Sample Scout', exact: true }).waitFor();
    assert.deepEqual(shiftWrites, [], 'moving between paired columns only changes the draft');
    const saved = page.waitForResponse(response =>
      new URL(response.url()).pathname === shiftWritePath && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Save Shift', exact: true }).click();
    assert.equal((await saved).status(), 200);
    await page.getByText('Shift saved', { exact: true }).waitFor();
    await page.getByRole('button', { name: /Matches 11–14/ }).click();
    await page.getByTestId('shift-station-0').getByRole('button', { name: 'Move Sample Scout', exact: true }).waitFor();
    assert.equal(shiftWrites.length, 1);
  } else {
    assert.equal(await shiftsLink.count(), 0);
    assert.deepEqual(shiftWrites, []);
  }
  if (verified) await checkReportFlags();
  await page.getByRole('button', { name: 'Account settings' }).click();
  if (verified) {
    const openAccount = () => page.getByRole('button', { name: 'Account settings' }).click();
    assert.equal(browserStorage.includes('fixture-binding'), false);
    assert.equal(browserStorage.includes('fixture-challenge'), false);
    await page.getByRole('button', { name: 'Manage my Team' }).click();
    await page.getByText('Reports Submitted', { exact: true }).waitFor();
    await page.getByText('321', { exact: true }).waitFor();
    await openAccount();
    await page.getByRole('button', { name: 'Contact us', exact: true }).click();
    await page.getByRole('textbox', { name: 'Subject' }).fill('Fixture question');
    await page.getByRole('textbox', { name: 'Message' }).fill('Synthetic contact test.');
    await page.getByRole('button', { name: 'Send Message' }).click();
    await page.getByText('Message sent', { exact: true }).waitFor();
    await openAccount();
    assert.ok(calls.totals > 0);
    assert.equal(calls.contact, 1);
    assert.equal(calls.oauthChallenges, 1);
    assert.equal(calls.sessions, 1);
    assert.equal(calls.bootstrap, 1);
  }
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await page.getByText('Log out of Lovat?', { exact: true }).waitFor();
  const returned = page.waitForResponse(response => response.url() === origin + '/' && response.request().isNavigationRequest());
  await page.getByRole('button', { name: 'Log out', exact: true }).last().click();
  await returned;
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
  assert.equal(calls.logout, 1);
  assert.equal(calls.revoke, verified ? 1 : 0);
  await page.goto(origin + '/?code=unmatched&state=unmatched');
  await page.getByText('Sign-in couldn’t be completed. Try signing in again.', { exact: true }).waitFor();
  assert.equal(calls.token, 1);
  assert.equal(new URL(page.url()).search, '');
  assert.deepEqual(calls.unexpected, []);
  if (verified) console.log('Browser verified sign-in, desktop manual picklist editing with explicit save, keyboard whiteboard edits and undo, shift save serialization, transient schedule failure and permission loss, team totals, contact receipt and logout against intercepted services.');
  else console.log('Configured browser exercised the real SDK PKCE exchange and logout against an intercepted provider and API. It verified read-only picklists and whiteboards, rejected an unmatched callback, and kept access tokens out of browser storage.');
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
