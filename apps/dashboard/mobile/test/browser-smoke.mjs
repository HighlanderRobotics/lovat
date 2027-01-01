import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { serveBrowserPreview } from '../scripts/serve-browser-preview.mjs';

const server = serveBrowserPreview(0);
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  async function download(trigger, filename) {
    const [file] = await Promise.all([desktop.waitForEvent('download', { timeout: 8000 }), trigger.click()]);
    assert.equal(file.suggestedFilename(), filename);
    assert.equal(await file.failure(), null);
    assert.ok(file.url().startsWith('blob:' + origin), 'downloads must stay local to the browser');
    return readFile(await file.path(), 'utf8');
  }
  const external = [];
  const errors = [];
  desktop.on('request', request => { if (!request.url().startsWith(origin + '/') && !request.url().startsWith('data:')) external.push(request.url()); });
  desktop.on('pageerror', error => errors.push(error.message));
  await desktop.goto(origin);
  await desktop.getByRole('status').filter({ hasText: 'Browser preview · sample data only' }).waitFor();
  await desktop.getByRole('button', { name: 'Lovat home' }).waitFor();
  await desktop.getByText('Preview Invitational', { exact: true }).waitFor();
  const motionPhone = await browser.newPage({ viewport: { width: 393, height: 852 }, reducedMotion: 'no-preference' });
  motionPhone.on('pageerror', error => errors.push(error.message));
  await motionPhone.goto(origin);
  const motionHome = motionPhone.getByTestId('dashboard-home');
  const openSchedule = motionHome.getByRole('button', { name: 'Matches', exact: true });
  await openSchedule.waitFor();
  const homeHeight = await motionHome.evaluate(el => el.clientHeight);
  const navigationDock = motionPhone.getByTestId('dashboard-bottom-tab-bar');
  const homeDock = await navigationDock.boundingBox();
  assert.ok(homeDock && homeDock.y + homeDock.height === 852, 'the dock is at the bottom of Home');
  await openSchedule.evaluate(el => { el.click(); el.click(); });
  const matchList = motionPhone.getByTestId('match-schedule-list');
  await matchList.waitFor();
  assert.equal(await motionHome.evaluate(el => el.clientHeight), homeHeight,
    'leaving Home must not resize it while the dock stays pinned');
  assert.deepEqual(await navigationDock.boundingBox(), homeDock, 'Schedule keeps the same bottom dock');
  const searchMatches = motionPhone.getByRole('textbox', { name: 'Search matches' });
  await searchMatches.fill('Qualification 12');
  const firstMatch = matchList.getByRole('button', { name: /Qualification 12/ }).first();
  await firstMatch.click();
  await motionPhone.getByText('Scouting Reports', { exact: true }).waitFor();
  assert.deepEqual(await navigationDock.boundingBox(), homeDock, 'Match Details keeps the same bottom dock');
  await motionPhone.getByRole('button', { name: 'Back', exact: true }).click();
  assert.equal(await searchMatches.inputValue(), 'Qualification 12', 'back restores the same schedule scene');
  await motionPhone.getByRole('button', { name: 'Back', exact: true }).click();
  await openSchedule.waitFor();
  assert.equal(await motionHome.evaluate(el => el.clientHeight), homeHeight);
  const motionScouting = motionPhone.getByRole('tab', { name: 'Scouting', exact: true });
  await motionScouting.click();
  const manageAssignments = motionPhone.getByRole('button', { name: 'Manage assignments', exact: true });
  await manageAssignments.waitFor();
  const scouters = motionPhone.getByRole('tab', { name: 'Scouters', exact: true });
  await scouters.waitFor();
  await motionPhone.waitForFunction(() => {
    const scene = document.querySelector('[data-testid="dashboard-tab-scene-Scouting"]');
    return scene && getComputedStyle(scene).transform === 'none';
  });
  const scoutingTitle = motionPhone.getByText('Scouting', { exact: true }).filter({ visible: true }).first();
  const manageBounds = await manageAssignments.boundingBox();
  const titleBounds = await scoutingTitle.boundingBox();
  const dockBounds = await motionScouting.boundingBox();
  const sampled = await scouters.evaluate(button => new Promise(resolve => {
    button.click();
    const pane = document.querySelector('[data-testid="scouting-pane-Scouters"]');
    let frames = 0;
    function sample() {
      const transform = getComputedStyle(pane).transform;
      const x = transform === 'none' ? 0 : new DOMMatrix(transform).m41;
      const outgoing = document.querySelector('[data-testid="scouting-pane-Schedule"]');
      if (x > 0.5 && getComputedStyle(outgoing).opacity === '1') resolve(true);
      else if (++frames >= 20) resolve(false);
      else requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }));
  assert.equal(sampled, true, 'the new Scouting pane slides in above the opaque previous pane');
  assert.deepEqual(await scoutingTitle.boundingBox(), titleBounds, 'Scouting header stays fixed');
  assert.deepEqual(await motionScouting.boundingBox(), dockBounds, 'main dock stays fixed during the subtab motion');
  const addScouter = motionPhone.getByRole('button', { name: 'Add scouter', exact: true });
  await motionPhone.waitForFunction(() => getComputedStyle(document.querySelector('[data-testid="scouting-pane-Scouters"]')).transform === 'none');
  const addBounds = await addScouter.boundingBox();
  assert.ok(addBounds && manageBounds);
  assert.deepEqual(addBounds, manageBounds, 'Add scouter aligns with Manage assignments');
  assert.equal(await motionPhone.getByTestId('add-scouter-footer').evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  const directoryBounds = await motionPhone.getByTestId('scouter-directory-list').boundingBox();
  assert.ok(directoryBounds && directoryBounds.y + directoryBounds.height > addBounds.y + addBounds.height,
    'the scouter list continues behind the floating button');
  async function checkStickyScouterSearch(scope, group) {
    const search = scope.getByRole('textbox', { name: 'Search scouters' });
    const list = scope.getByTestId('scouter-directory-list');
    const target = list.getByRole('button', { name: new RegExp(group + ' Scout 20') });
    await target.waitFor();
    const start = await search.boundingBox();
    assert.ok(start);
    assert.ok(await list.evaluate(el => {
      el.scrollTop = 240;
      return el.scrollTop > 100;
    }), 'the ' + group.toLowerCase() + ' directory has a real scroll offset');
    const end = await search.boundingBox();
    assert.ok(end && Math.abs(start.y - end.y) < 1, 'the search stays pinned while rows scroll');
    await search.fill(group + ' Scout 20');
    assert.equal(await list.getByRole('button').count(), 1);
    await target.waitFor();
    await search.fill('');
  }
  const activeDirectory = motionPhone.getByTestId('active-scouter-directory');
  await checkStickyScouterSearch(activeDirectory, 'Active');
  await motionPhone.getByRole('button', { name: 'Archived scouters', exact: true }).click();
  await motionPhone.getByText('Archived Scouters', { exact: true }).waitFor();
  await checkStickyScouterSearch(motionPhone.getByTestId('archived-scouter-directory'), 'Archived');
  await motionPhone.getByRole('button', { name: 'Back', exact: true }).click();
  await addScouter.click();
  await motionPhone.getByRole('heading', { name: 'Add scouter', exact: true }).waitFor();
  await motionPhone.close();
  const emptyPhone = await browser.newPage({ viewport: { width: 393, height: 852 }, reducedMotion: 'reduce' });
  emptyPhone.on('pageerror', error => errors.push(error.message));
  await emptyPhone.goto(origin);
  await emptyPhone.getByRole('button', { name: 'Search teams', exact: true }).click();
  await emptyPhone.getByRole('textbox', { name: 'Search teams' }).fill('9907');
  await emptyPhone.getByRole('button', { name: '9907 Demo No Data' }).click();
  async function checkTeamEmpty(kind, title, frameHeight) {
    const state = emptyPhone.getByTestId('team-lookup-empty-' + kind);
    await state.getByRole('heading', { name: title, exact: true }).waitFor();
    const art = state.locator('img');
    assert.ok(await art.evaluate(img => img.decode().then(() => img.naturalWidth > 1000)));
    const bounds = await art.boundingBox();
    assert.ok(bounds && Math.abs(bounds.width - 341) < 1 && Math.abs(bounds.height - frameHeight) < 1,
      'Team Lookup ' + kind + ' illustration matches its Figma frame');
  }
  await checkTeamEmpty('overview', 'No info for this team', 125);
  await emptyPhone.getByRole('tab', { name: 'Matches', exact: true }).click();
  await checkTeamEmpty('matches', 'No matches for this team', 125);
  await emptyPhone.getByRole('tab', { name: 'Data', exact: true }).click();
  await checkTeamEmpty('data', 'No data for this team', 333);
  await emptyPhone.getByRole('tab', { name: 'Breakdowns', exact: true }).click();
  await checkTeamEmpty('data', 'No data for this team', 333);
  await emptyPhone.getByRole('tab', { name: 'Notes', exact: true }).click();
  await checkTeamEmpty('notes', 'No notes for this team', 333);
  await emptyPhone.getByRole('button', { name: 'Lovat Match Scouting', exact: true }).click();
  await emptyPhone.getByRole('button', { name: /^Sample pit scouting/ }).click();
  await checkTeamEmpty('data', 'No data for this team', 333);
  await emptyPhone.getByRole('button', { name: 'Sample pit scouting (No reports)', exact: true }).waitFor();
  await emptyPhone.setViewportSize({ width: 320, height: 852 });
  const narrowEmpty = await emptyPhone.getByTestId('team-lookup-empty-data').locator('img').boundingBox();
  assert.ok(narrowEmpty && narrowEmpty.width < 341 && Math.abs(narrowEmpty.width / narrowEmpty.height - 341 / 333) < 0.02,
    'the artwork scales without stretching below Figma phone width');
  await emptyPhone.close();
  const phoneHome = await browser.newPage({ viewport: { width: 393, height: 852 }, reducedMotion: 'reduce' });
  phoneHome.on('pageerror', error => errors.push(error.message));
  await phoneHome.goto(origin);
  const home = phoneHome.getByTestId('dashboard-home');
  await home.getByRole('button', { name: 'Choose tournament' }).waitFor();
  const tournamentName = home.getByTestId('home-tournament-name');
  await tournamentName.waitFor();
  assert.equal(await tournamentName.evaluate(el => getComputedStyle(el).whiteSpace), 'nowrap');
  assert.equal((await home.getByRole('button', { name: 'Choose tournament' }).boundingBox()).height, 186);
  const bridge = home.getByTestId('home-tournament-photo');
  await bridge.waitFor();
  assert.ok(await bridge.locator('img').evaluate(img => img.decode().then(() => img.naturalWidth >= 1200)));
  const photo = await bridge.boundingBox();
  const hero = await home.getByRole('button', { name: 'Choose tournament' }).boundingBox();
  assert.ok(photo && hero && Math.abs(hero.y - photo.y - hero.height * 0.065) < 2, 'use the Figma top-anchored bridge crop');
  const avatar = home.getByTestId('home-account-avatar');
  const avatarBorder = await avatar.evaluate(el => [getComputedStyle(el).borderTopWidth, getComputedStyle(el).borderTopColor]);
  assert.deepEqual(avatarBorder, ['1px', 'rgb(107, 104, 112)'], 'the quieter account avatar keeps a visible border');
  assert.equal(await avatar.getByText('PL', { exact: true }).evaluate(el => getComputedStyle(el).color), 'rgb(171, 167, 176)');
  const searchButton = home.getByRole('button', { name: 'Search teams', exact: true });
  const searchGlyph = await searchButton.locator('img').boundingBox();
  const searchButtonBounds = await searchButton.boundingBox();
  const avatarBounds = await home.getByTestId('home-account-avatar').boundingBox();
  assert.ok(searchGlyph && searchButtonBounds && avatarBounds);
  const centerY = ({ y, height }) => y + height / 2;
  assert.ok(Math.abs(centerY(searchGlyph) - centerY(avatarBounds)) < 1, 'search glyph aligns with the account avatar');
  assert.ok(searchButtonBounds.width >= 44 && searchButtonBounds.height >= 44, 'search retains its touch target');
  const logoTile = home.getByTestId('team-logo-9901').first();
  const logoArtwork = logoTile.locator('img');
  await logoArtwork.waitFor();
  await phoneHome.waitForFunction(() => {
    const tile = document.querySelector('[data-testid="team-logo-9901"]');
    const art = tile?.querySelector('img');
    return art?.complete && art.naturalWidth > 0 && !tile.textContent;
  });
  assert.equal(await logoTile.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  assert.equal((await logoTile.boundingBox()).width, 38);
  assert.equal((await logoArtwork.boundingBox()).width, 24);
  const mountedTabs = phoneHome.getByTestId(/^dashboard-tab-scene-/);
  assert.equal(await mountedTabs.count(), 1, 'only Home mounts at launch');
  await home.getByRole('button', { name: 'Qualification 13 NEXT SCHEDULED MATCH' }).waitFor();
  const homeCard = home.getByTestId('dashboard-match-card').filter({ hasText: 'Qualification 13' });
  await home.getByRole('button', { name: 'Qualification 14 NEXT FOR 9901' }).waitFor();
  assert.equal(await home.getByTestId('dashboard-match-card').count(), 2, 'Home displays two real match cards');
  const cardLayout = async card => {
    const parts = ['heading', 'alliance-blue', 'alliance-red'];
    return Promise.all(parts.map(part => card.getByTestId('match-card-' + part).evaluate(el => ({
      height: el.getBoundingClientRect().height,
      padding: getComputedStyle(el).padding,
      gap: getComputedStyle(el).gap,
      background: getComputedStyle(el).backgroundColor,
    }))));
  };
  const homeCardLayout = await cardLayout(homeCard);
  async function checkRightScores(card, scores) {
    for (const [side, label] of Object.entries(scores)) {
      const column = card.getByTestId('match-card-right-score-' + side);
      await column.getByLabel(label, { exact: true }).waitFor();
      const [bounds, teams, alliance] = await Promise.all([
        column.boundingBox(), card.getByTestId('match-card-teams-' + side).boundingBox(),
        card.getByTestId('match-card-alliance-' + side).boundingBox(),
      ]);
      assert.ok(bounds && teams && alliance && Math.abs(bounds.width - 47) < 1 &&
        Math.abs(bounds.x - teams.x - teams.width) < 1 &&
        Math.abs(bounds.x + bounds.width - alliance.x - alliance.width) < 1 &&
        Math.abs(bounds.y - alliance.y) < 1 && Math.abs(bounds.height - alliance.height) < 1,
        side + ' score sits in the right column of its own alliance row');
    }
  }
  const finalScores = { red: 'Red official score: 142', blue: 'Blue official score: 121' };
  await home.getByRole('button', { name: /Qualification 13 NEXT SCHEDULED MATCH/ }).waitFor();
  const nextHomeScore = home.getByTestId('dashboard-match-card').filter({ hasText: 'Qualification 14' });
  const predictions = { red: 'Red predicted score: 138', blue: 'Blue predicted score: 126' };
  for (const side of ['red', 'blue']) {
    await nextHomeScore.getByTestId('match-card-right-score-' + side).getByText('Predicted', { exact: true }).waitFor();
  }
  await checkRightScores(nextHomeScore, predictions);
  for (const side of ['red', 'blue']) {
    const bonuses = nextHomeScore.getByTestId('match-card-right-score-' + side);
    assert.equal(await bonuses.getByRole('img', { name: /unavailable$/ }).count(), 3,
      'missing forecast RPs stay visible and are not marked as losses');
  }
  await phoneHome.setViewportSize({ width: 320, height: 852 });
  await checkRightScores(homeCard, predictions);
  await checkRightScores(nextHomeScore, predictions);
  for (const card of [homeCard, nextHomeScore]) {
    assert.ok(await card.evaluate(el => el.scrollWidth <= el.clientWidth), 'full match cards fit a narrow phone');
  }
  await phoneHome.setViewportSize({ width: 393, height: 852 });
  await home.getByRole('button', { name: '9902, Demo Circuits', exact: true }).first().click();
  await phoneHome.getByTestId('team-lookup-identity-9902').getByText('Demo Circuits', { exact: true }).waitFor();
  await phoneHome.getByRole('tab', { name: 'Matches', exact: true }).click();
  const lookupCard = phoneHome.getByTestId('dashboard-match-card').filter({ hasText: 'Qualification 12' }).filter({ visible: true });
  await lookupCard.waitFor();
  await checkRightScores(lookupCard, finalScores);
  const lookupRP = lookupCard.getByTestId('match-card-right-score-red');
  const earnedRP = lookupRP.getByRole('img', { name: 'Red Energized: earned', exact: true });
  const emptyRP = lookupRP.getByRole('img', { name: 'Red Supercharged: not earned', exact: true });
  assert.equal(await lookupRP.getByRole('img').count(), 3);
  for (const point of [earnedRP, emptyRP]) {
    const glyph = await point.boundingBox();
    assert.ok(glyph && glyph.width === 12 && glyph.height === 12, 'Home uses equal-size ranking circles');
  }
  assert.equal(await earnedRP.locator('svg').count(), 1, 'earned ranking bonuses have a check');
  assert.equal(await emptyRP.locator('svg').count(), 0, 'unearned ranking bonuses are empty circles');
  for (const name of ['Demo Highlanders', 'Demo Circuits', 'Demo Mechanics', 'Demo Switchbacks', 'Demo Bearings', 'Demo Assembly']) {
    await lookupCard.getByText(name, { exact: true }).waitFor();
  }
  assert.deepEqual(await cardLayout(lookupCard), homeCardLayout, 'Home and Team Lookup use the same match layout');

  await phoneHome.getByRole('button', { name: 'Back', exact: true }).last().click();
  await home.getByRole('button', { name: 'Search teams', exact: true }).click();
  assert.equal(await home.getByText('Lovat', { exact: true }).count(), 0);
  assert.equal(await home.getByRole('button', { name: 'Settings', exact: true }).count(), 0);
  await home.getByRole('textbox', { name: 'Search teams' }).fill('Circuits');
  await home.getByRole('button', { name: '9902 Demo Circuits', exact: true }).click();
  await phoneHome.getByTestId('team-lookup-identity-9902').getByText('Demo Circuits', { exact: true }).waitFor();
  await phoneHome.getByRole('button', { name: 'Back', exact: true }).last().click();
  await home.getByRole('button', { name: 'Close search' }).click();
  await home.getByRole('button', { name: 'Choose tournament' }).click();
  await phoneHome.getByRole('textbox', { name: 'Search tournaments' }).waitFor();
  await phoneHome.getByRole('button', { name: 'Back', exact: true }).last().click();
  await home.getByRole('button', { name: 'Settings', exact: true }).click();
  await phoneHome.getByText('At tournament', { exact: true }).waitFor();
  assert.equal(await phoneHome.getByRole('button', { name: 'Favorite Teams', exact: true }).count(), 0);
  await phoneHome.getByRole('button', { name: 'Back', exact: true }).last().click();
  await home.getByRole('button', { name: 'Search teams', exact: true }).click();
  await home.getByRole('textbox', { name: 'Search teams' }).fill('Circuits');
  const scoutingTab = phoneHome.getByRole('tab', { name: 'Scouting', exact: true });
  const labelSize = () => scoutingTab.getByText('Scouting', { exact: true }).evaluate(el => getComputedStyle(el).fontSize);
  const inactiveSize = await labelSize();
  await scoutingTab.click();
  assert.equal(await labelSize(), inactiveSize, 'active tab does not resize its title');
  assert.equal(await scoutingTab.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)', 'selected dock tab has no background tint');
  await phoneHome.getByRole('tab', { name: 'Scouters', exact: true }).click();
  assert.equal(await phoneHome.getByTestId('scouting-pane-Scouters').evaluate(el => getComputedStyle(el).transform), 'none',
    'Reduce Motion skips the tab slide');
  await phoneHome.getByRole('tab', { name: 'Schedule', exact: true }).click();
  const assignmentFooter = phoneHome.getByTestId('manage-assignments-footer');
  const scheduleCoverage = phoneHome.getByTestId('scouting-coverage-list');
  const footerButtonBounds = await assignmentFooter.getByRole('button', { name: 'Manage assignments', exact: true }).boundingBox();
  const scheduleBounds = await scheduleCoverage.boundingBox();
  assert.ok(footerButtonBounds && scheduleBounds && scheduleBounds.y + scheduleBounds.height > footerButtonBounds.y + footerButtonBounds.height);
  assert.equal(await assignmentFooter.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  const submittedCell = phoneHome.getByRole('button', { name: /^Q12, R1, team .*submitted/ });
  const emptyCell = phoneHome.getByRole('button', { name: /^Q12, R2, team .*Unassigned/ });
  await submittedCell.waitFor();
  const coverageRow = scheduleCoverage.getByTestId(/^scouting-coverage-row-/).filter({
    has: submittedCell,
  });
  await coverageRow.waitFor();
  async function checkCoverageWidth() {
    const row = await coverageRow.boundingBox();
    const list = await scheduleCoverage.boundingBox();
    const cells = await coverageRow.getByRole('button', { name: /Q12, [RB][123]/ }).all();
    assert.equal(cells.length, 6);
    const bounds = await Promise.all(cells.map(cell => cell.boundingBox()));
    assert.ok(row && list && bounds.every(cell => cell &&
      Math.abs(cell.height - cell.width * 22 / 40) < 1 &&
      Math.abs(cell.width - (row.width - 79) / 6) < 1), 'the six cells keep the Figma 40:22 aspect ratio');
    for (const i of [1, 2, 3, 4, 5]) {
      assert.ok(Math.abs(bounds[i].x - bounds[i - 1].x - bounds[i - 1].width) < 1,
        'adjacent station cells touch');
    }
    const matchNumber = await coverageRow.getByRole('button', { name: 'Qualification 12', exact: true }).boundingBox();
    assert.ok(matchNumber && Math.abs(matchNumber.x - row.x) < 1 &&
      Math.abs(bounds[0].x - matchNumber.x - matchNumber.width - 3) < 1,
      'match numbers sit to the left of one connected station grid');
    const gridLeft = bounds[0].x;
    const gridRight = bounds.at(-1).x + bounds.at(-1).width;
    assert.ok(Math.abs(row.x - list.x) < 1 &&
      Math.abs(row.x + row.width - (list.x + list.width)) < 1 &&
      Math.abs(row.x + row.width - gridRight - 39.5) < 1 &&
      Math.abs((gridLeft + gridRight) / 2 - (list.x + list.width / 2)) < 1,
      'the matrix is centered with equal side columns without reducing its original size');
    assert.equal(await scheduleCoverage.evaluate(el => el.scrollWidth <= el.clientWidth), true);
    const border = await emptyCell.evaluate(el => {
      const { borderRightWidth, borderRightColor } = getComputedStyle(el);
      return { width: parseFloat(borderRightWidth), color: borderRightColor };
    });
    assert.ok(border.width > 0 && border.width <= 1, 'station dividers are hairlines');
    assert.equal(border.color, 'rgba(255, 255, 255, 0.12)', 'station dividers use a low-contrast stroke');
    for (const cell of [submittedCell, emptyCell]) {
      const mark = await cell.locator('img').first().boundingBox();
      assert.ok(mark && Math.abs(mark.width - mark.height) < 1 &&
        Math.abs(mark.width - (row.width - 79) / 6 * 12 / 40) < 1, 'icons scale with station cells');
    }
    return bounds[0].height;
  }
  const fullCellHeight = await checkCoverageWidth();
  const separator = await scheduleCoverage.getByTestId('scouting-shift-separator').first().boundingBox();
  const matrixRow = await coverageRow.boundingBox();
  assert.ok(separator && matrixRow && separator.height <= 1 &&
    Math.abs(separator.width - matrixRow.width + 79) < 1 &&
    Math.abs(separator.x + separator.width / 2 - matrixRow.x - matrixRow.width / 2) < 1,
    'shifts are separated by a centered thin line matching the station grid');
  const dividerSpacing = await scheduleCoverage.getByTestId('scouting-shift-separator').first().evaluate(el => {
    const { marginTop, marginBottom } = getComputedStyle(el);
    return [marginTop, marginBottom];
  });
  assert.deepEqual(dividerSpacing, ['14px', '14px'], 'only shift boundaries get extra space');
  assert.equal(await coverageRow.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  await phoneHome.setViewportSize({ width: 320, height: 852 });
  assert.ok(await checkCoverageWidth() < fullCellHeight, 'widening the row also makes its connected cells taller');
  await phoneHome.setViewportSize({ width: 393, height: 852 });
  assert.equal(await submittedCell.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(121, 63, 62)');
  assert.equal(await emptyCell.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(41, 41, 41)');
  const postMatch = phoneHome.getByRole('button', { name: 'Post-match questions', exact: true });
  await postMatch.click();
  await phoneHome.getByText('Post-match driver rating', { exact: true }).waitFor();
  await phoneHome.getByRole('tab', { name: 'Responses', exact: true }).last().click();
  await phoneHome.getByText('No responses yet', { exact: true }).waitFor();
  await phoneHome.getByRole('button', { name: 'Back', exact: true }).last().click();
  const mainAlliance = phoneHome.getByRole('button', { name: /^Scouting alliance/ });
  await mainAlliance.waitFor();
  await phoneHome.getByRole('tab', { name: 'Responses', exact: true }).click();
  await phoneHome.getByPlaceholder('Search responses').waitFor();
  assert.equal(await mainAlliance.count(), 0, 'Responses has no alliance button');
  await phoneHome.getByRole('tab', { name: 'Schedule', exact: true }).click();
  await mainAlliance.waitFor();
  const headerActions = phoneHome.getByTestId('scouting-header-actions');
  const legend = headerActions.getByRole('button', { name: 'Coverage legend', exact: true });
  assert.equal(await phoneHome.getByRole('button', { name: 'Coverage legend', exact: true }).count(), 1);
  assert.equal(await scheduleCoverage.getByRole('button', { name: 'Coverage legend', exact: true }).count(), 0);
  const toolBounds = await legend.boundingBox();
  const scanBounds = await headerActions.getByRole('button', { name: 'Scan QR codes', exact: true }).boundingBox();
  assert.ok(toolBounds && scanBounds && Math.abs(toolBounds.y - scanBounds.y) < 1, 'legend shares the existing header row');
  const firstRow = await scheduleCoverage.getByTestId(/^scouting-coverage-row-.*qm11$/).boundingBox();
  const secondRow = await coverageRow.boundingBox();
  assert.ok(firstRow && secondRow && Math.abs(secondRow.y - firstRow.y - firstRow.height) < 1,
    'consecutive rows within a shift touch');
  assert.equal(await scheduleCoverage.getByText(/^(Quals|Eliminations) \d/).count(), 0);
  const firstStation = scheduleCoverage.getByRole('button', { name: /^Q11, R1, team/ });
  const lastStation = scheduleCoverage.getByRole('button', { name: /^Q14, B3, team/ });
  assert.equal(await firstStation.evaluate(el => getComputedStyle(el).borderTopLeftRadius), '7px');
  assert.equal(await lastStation.evaluate(el => getComputedStyle(el).borderBottomRightRadius), '7px');
  await legend.click();
  await phoneHome.getByText('How to read this table', { exact: true }).waitFor();
  await phoneHome.getByRole('button', { name: 'Done', exact: true }).click();
  const scanner = phoneHome.getByRole('button', { name: 'Scan QR codes', exact: true });
  await scanner.waitFor();
  const scannerBounds = await scanner.boundingBox();
  assert.ok(scannerBounds.width >= 44 && scannerBounds.height >= 44, 'scanner has a full mobile tap target');
  const scannerImage = scanner.locator('img');
  await scannerImage.waitFor({ state: 'attached' });
  assert.ok(await scannerImage.evaluate(image => image.decode().then(() => image.naturalWidth >= 20)),
    'scanner loads the outlined QR scanner icon');
  await phoneHome.getByRole('button', { name: 'Qualification 12', exact: true }).click();
  const focusCard = phoneHome.getByTestId('scouting-focus-match-card');
  await focusCard.getByRole('heading', { name: 'Qualification 12', exact: true }).waitFor();
  await focusCard.getByText('Unassigned', { exact: true }).first().waitFor();
  await phoneHome.getByText('2/6 alliance reports', { exact: true }).waitFor();
  await phoneHome.getByText(/B2: Demo Partner Scout/).waitFor();
  await phoneHome.getByRole('button', { name: 'Dismiss match focus', exact: true }).click({ position: { x: 8, y: 8 } });
  await focusCard.waitFor({ state: 'hidden' });
  await phoneHome.getByRole('button', { name: 'Scouting alliance', exact: true }).click();
  await phoneHome.getByText('Your alliance', { exact: true }).waitFor();
  await phoneHome.getByText('scouting@example.invalid', { exact: true }).waitFor();
  await phoneHome.getByRole('button', { name: 'Invite teams', exact: true }).click();
  await phoneHome.getByText('9903 · Demo Mechanics', { exact: true }).waitFor();
  await phoneHome.getByRole('button', { name: 'Back', exact: true }).last().click();
  await phoneHome.context().grantPermissions(['camera'], { origin });
  await scanner.click();
  const scannerGuides = phoneHome.getByTestId('qr-scanner-guides');
  await scannerGuides.waitFor();
  assert.ok(await scannerGuides.locator('img').evaluate(image => image.decode().then(() => image.naturalWidth > 100)));
  await phoneHome.getByRole('button', { name: 'Back', exact: true }).last().click();
  assert.equal(await mountedTabs.count(), 2, 'the first visit mounts Scouting and retains Home');
  await phoneHome.getByRole('tab', { name: 'Home', exact: true }).click();
  assert.equal(await home.getByRole('textbox', { name: 'Search teams' }).inputValue(), 'Circuits');
  await home.getByRole('button', { name: 'Close search' }).click();
  await phoneHome.setViewportSize({ width: 393, height: 590 });
  const homeScroll = phoneHome.getByTestId('dashboard-home-scroll');
  await homeScroll.hover();
  await phoneHome.mouse.wheel(0, 100);
  await phoneHome.waitForFunction(() => document.querySelector('[data-testid="dashboard-home-scroll"]').scrollTop > 30);
  const priorOffset = await homeScroll.evaluate(el => el.scrollTop);
  await scoutingTab.click();
  await phoneHome.getByRole('tab', { name: 'Home', exact: true }).click();
  await phoneHome.waitForFunction(expected => Math.abs(document.querySelector('[data-testid="dashboard-home-scroll"]').scrollTop - expected) <= 2, priorOffset);
  await phoneHome.close();
  await desktop.getByRole('button', { name: 'Match schedule', exact: true }).click();
  await desktop.getByRole('textbox', { name: 'Search matches' }).fill('Q12');
  await desktop.getByRole('button', { name: 'Qualification 12 SCOUTED' }).waitFor();
  await desktop.getByRole('button', { name: 'Qualification 13 UPCOMING' }).waitFor({ state: 'hidden' });
  await desktop.getByRole('button', { name: 'Qualification 12 SCOUTED' }).click();
  await desktop.getByText('Scouting Reports', { exact: true }).waitFor();
  const finalBug = desktop.getByTestId('match-scorebug-final');
  await finalBug.waitFor();
  const finalFrame = await finalBug.boundingBox();
  assert.equal(finalFrame.height, 41, 'the final score is a compact mobile scorebug');
  assert.equal(await finalBug.evaluate(el => getComputedStyle(el).borderRadius), '7px');
  const redOfficial = finalBug.getByLabel('Red official score: 142', { exact: true });
  assert.equal(await redOfficial.evaluate(el => getComputedStyle(el).textDecorationLine), 'underline');
  const earned = finalBug.getByLabel('Red Energized: earned', { exact: true });
  const unearned = finalBug.getByLabel('Red Supercharged: not earned', { exact: true });
  assert.equal((await earned.boundingBox()).height, (await unearned.boundingBox()).height);
  assert.equal((await earned.boundingBox()).y, (await unearned.boundingBox()).y, 'RP circles sit in a horizontal group');
  assert.equal(await earned.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(229, 156, 155)');
  assert.equal(await unearned.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  await desktop.getByText('Fixture red alliance note', { exact: true }).waitFor();
  await desktop.getByText('Fixture scout', { exact: true }).waitFor();
  assert.equal(await desktop.getByText('Do not show this other match note', { exact: true }).count(), 0);
  await desktop.getByLabel('Fouls: 0', { exact: true }).waitFor();
  await desktop.getByRole('tab', { name: 'Blue', exact: true }).click();
  await desktop.getByText('Fixture blue robot issue', { exact: true }).waitFor();
  await desktop.getByLabel('Auto Climb: unavailable', { exact: true }).waitFor();
  assert.equal(await desktop.getByText('Unauthorized fixture author', { exact: true }).count(), 0);
  assert.equal(await desktop.getByText('Fixture red alliance note', { exact: true }).count(), 0);
  await desktop.getByRole('tab', { name: 'Red', exact: true }).click();
  await desktop.getByRole('button', { name: '9901 Demo Highlanders' }).click();
  await desktop.getByText('1-1-0', { exact: true }).waitFor();
  await desktop.getByRole('button', { name: 'Favorite team', exact: true }).click();
  const favorite = desktop.getByRole('button', { name: 'Remove favorite', exact: true });
  await favorite.getByTestId('favorite-filled-glyph').waitFor();
  await favorite.click();
  await desktop.getByRole('button', { name: 'Favorite team', exact: true }).waitFor();
  const scores = desktop.getByRole('slider', { name: 'Qualification scores by match' });
  await scores.waitFor();
  assert.match(await scores.getAttribute('aria-valuetext'), /Qualification 12, Alliance: 142, Opponent: 121/);
  await scores.focus();
  await desktop.keyboard.press('Home');
  assert.match(await scores.getAttribute('aria-valuetext'), /Qualification 11, Alliance: 120, Opponent: 141/);
  await desktop.keyboard.press('ArrowRight');
  assert.equal(await scores.getAttribute('aria-valuenow'), '2');
  await scores.scrollIntoViewIfNeeded();
  const bounds = await scores.boundingBox();
  await desktop.mouse.move(bounds.x + bounds.width * .85, bounds.y + bounds.height / 2);
  await desktop.mouse.down();
  await desktop.mouse.move(bounds.x + bounds.width * .15, bounds.y + bounds.height / 2, { steps: 5 });
  await desktop.mouse.up();
  await desktop.waitForFunction(() => document.querySelector('[role="slider"][aria-label="Qualification scores by match"]')?.getAttribute('aria-valuenow') === '1', undefined, { timeout: 4000 });
  await desktop.setViewportSize({ width: 393, height: 852 });
  await desktop.waitForFunction(() => (document.querySelector('[data-testid="match-score-chart"]')?.getBoundingClientRect().height ?? 0) >= 200);
  await desktop.getByRole('tab', { name: 'Data', exact: true }).click();
  await desktop.getByRole('tab', { name: 'Notes', exact: true }).click();
  const eventNotes = desktop.getByRole('button', { name: 'Preview Invitational', exact: true });
  await eventNotes.waitFor();
  await desktop.getByText('Fixture red alliance note', { exact: true }).filter({ visible: true }).waitFor();
  await desktop.getByText('Another event note', { exact: true }).waitFor();
  await eventNotes.click();
  await desktop.getByText('Fixture red alliance note', { exact: true }).filter({ visible: true }).waitFor({ state: 'detached' });
  await desktop.getByText('Another event note', { exact: true }).waitFor();
  await desktop.getByRole('tab', { name: 'Breakdowns', exact: true }).click();
  const breakdown = desktop.getByTestId('breakdown-track');
  await breakdown.getByText('91%', { exact: true }).waitFor();
  assert.ok((await breakdown.boundingBox()).width > 300);
  const segment = breakdown.getByRole('button', { name: 'Continuous feeding, 3%', exact: true });
  await segment.hover();
  await desktop.mouse.down();
  const tooltip = breakdown.getByTestId('breakdown-segment-tooltip');
  await tooltip.getByText('Continuous feeding · 3%', { exact: true }).waitFor();
  await desktop.mouse.up();
  await tooltip.waitFor({ state: 'detached' });
  await segment.click();
  await tooltip.getByText('Continuous feeding · 3%', { exact: true }).waitFor();
  await segment.click();
  await tooltip.waitFor({ state: 'detached' });
  await desktop.getByRole('button', { name: 'Roles', exact: true }).click();
  await desktop.getByText('Role - 9901', { exact: true }).waitFor();
  await desktop.getByRole('heading', { name: 'Preview Invitational', exact: true }).waitFor();
  await desktop.getByRole('heading', { name: 'Another Preview Event', exact: true }).waitFor();
  const groupedRow = desktop.getByRole('button', { name: /Q12 · Fixture scout/ });
  await groupedRow.getByText('Offense, Defense', { exact: true }).waitFor();
  await desktop.setViewportSize({ width: 393, height: 852 });
  const chip = desktop.getByRole('button', { name: 'Offense', exact: true });
  const check = chip.locator('img');
  const chevron = groupedRow.locator('img');
  assert.equal((await chip.boundingBox()).height, 36, 'filter uses the Figma chip height');
  assert.ok((await groupedRow.boundingBox()).height <= 67, 'the report card uses Figma padding instead of the generic Card inset');
  for (const [image, size] of [[check, 14], [chevron, 18]]) {
    assert.ok(await image.evaluate(img => img.decode().then(() => img.naturalWidth > 0)));
    const bounds = await image.boundingBox();
    assert.ok(bounds && Math.abs(bounds.width - size) < 0.1 && Math.abs(bounds.height - size) < 0.1, 'the exact Figma asset keeps its exported dimensions');
  }
  await desktop.getByRole('button', { name: 'Continuous feeding', exact: true }).click();
  await desktop.getByRole('button', { name: /Q21 · Scouter from 9902/ }).waitFor();
  assert.equal(await groupedRow.count(), 0, 'switching chips filters the report groups');
  await desktop.setViewportSize({ width: 1280, height: 900 });
  await desktop.getByRole('button', { name: 'Back', exact: true }).last().click();
  await desktop.getByRole('tab', { name: 'Metrics', exact: true }).click();
  await desktop.getByRole('button', { name: /20.*Total/ }).click();
  const rankButton = desktop.getByRole('button', { name: 'Tournament rankings, team rank 1, 20', exact: true });
  await rankButton.click();
  await desktop.getByText('Tournament rankings', { exact: true }).waitFor();
  await desktop.getByText('Preview Invitational · Total', { exact: true }).waitFor();
  const tied = desktop.getByRole('button', { name: /#1.*9902.*Demo Circuits.*20/ });
  await tied.waitFor();
  await desktop.getByRole('button', { name: /#3.*9903.*Demo Mechanics.*0/ }).waitFor();
  assert.equal(await desktop.getByRole('button', { name: /#4.*9904/ }).count(), 0);
  await tied.click();
  await desktop.getByTestId('team-lookup-identity-9902').getByText('Demo Circuits', { exact: true }).waitFor();
  await desktop.getByText('Tournament rankings', { exact: true }).waitFor({ state: 'hidden' });
  assert.equal(await desktop.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await desktop.setViewportSize({ width: 1280, height: 900 });
  await desktop.getByRole('button', { name: 'Match schedule', exact: true }).click();
  await desktop.getByRole('textbox', { name: 'Search matches' }).fill('Qualification 11');
  await desktop.getByRole('button', { name: 'Qualification 11 SCOUTED' }).click();
  await desktop.getByLabel('Blue ranking bonuses unavailable', { exact: true }).waitFor();
  await desktop.getByRole('button', { name: 'Match schedule', exact: true }).click();
  await desktop.getByRole('textbox', { name: 'Search matches' }).fill('Qualification 13');
  await desktop.getByRole('button', { name: 'Qualification 13 UPCOMING' }).click();
  const forecastBug = desktop.getByTestId('match-scorebug-scheduled');
  const redForecast = forecastBug.getByLabel('Red predicted score: 138', { exact: true });
  const redChance = forecastBug.getByLabel('Red win chance 58%', { exact: true });
  const blueChance = forecastBug.getByLabel('Blue win chance 42%', { exact: true });
  await redForecast.waitFor();
  await forecastBug.getByText('Predicted', { exact: true }).waitFor();
  assert.equal((await forecastBug.boundingBox()).height, 41, 'prediction stays in the 41-point Figma frame');
  assert.equal(await forecastBug.evaluate(el => getComputedStyle(el).borderColor), 'rgb(110, 110, 110)');
  assert.ok((await redChance.boundingBox()).x < (await redForecast.boundingBox()).x &&
    (await redForecast.boundingBox()).x < (await blueChance.boundingBox()).x);
  await desktop.getByText('#4 → #1', { exact: true }).waitFor();
  await desktop.getByRole('tab', { name: 'Blue', exact: true }).click();
  await desktop.getByText('47', { exact: true }).waitFor();
  await desktop.getByText('#1 → #2', { exact: true }).waitFor();
  assert.equal(await desktop.getByRole('tab', { name: 'Loss', exact: true }).count(), 0, 'no pretend outcome controls');
  await desktop.getByRole('button', { name: 'Match schedule', exact: true }).click();
  await desktop.getByRole('textbox', { name: 'Search matches' }).fill('Qualification 12');
  await desktop.getByRole('button', { name: 'Qualification 12 SCOUTED' }).click();
  await desktop.getByRole('button', { name: 'Fixture A scout 9901' }).click();
  await desktop.getByText('9901 in Q12 - Fixture A scout', { exact: true }).waitFor();
  await desktop.getByText('Scoring & Feeding', { exact: true }).waitFor();
  await desktop.getByText('Synthetic scouting note.', { exact: true }).waitFor();
  await desktop.getByText('Synthetic intake issue.', { exact: true }).waitFor();
  await desktop.getByLabel('Feed shots: 0', { exact: true }).waitFor();
  await desktop.getByLabel('Accuracy: unavailable', { exact: true }).waitFor();
  await desktop.getByLabel('Defense Effectiveness: 1/5', { exact: true }).waitFor();
  await desktop.getByRole('button', { name: 'Flag report', exact: true }).waitFor();
  await desktop.getByRole('tab', { name: 'Timeline', exact: true }).click();
  await desktop.getByText('0:03', { exact: true }).waitFor();
  await desktop.getByText('1:02', { exact: true }).waitFor();
  const events = await desktop.getByText(/^(Started the match|Finished scoring at the hub · 18 points)$/).allTextContents();
  assert.deepEqual(events, ['Started the match', 'Finished scoring at the hub · 18 points']);
  await desktop.getByRole('button', { name: 'Match schedule', exact: true }).click();
  await desktop.getByRole('textbox', { name: 'Search matches' }).fill('Qualification 12');
  await desktop.getByRole('button', { name: 'Qualification 12 SCOUTED' }).click();
  await desktop.getByRole('button', { name: 'Fixture B scout 9901' }).click();
  await desktop.getByText('Report metrics unavailable for your selected sources', { exact: true }).waitFor();
  await desktop.getByRole('tab', { name: 'Timeline', exact: true }).click();
  await desktop.getByText('No timeline available', { exact: true }).waitFor();
  await desktop.getByRole('button', { name: /^Forms/ }).click();
  await desktop.getByRole('button', { name: 'Forms library', exact: true }).click();
  assert.equal(await desktop.getByRole('button', { name: /Post-match questions/ }).count(), 0);
  await desktop.getByText('Sample pit scouting', { exact: true }).click();
  await desktop.getByText('Intake consistency', { exact: true }).waitFor();
  await desktop.getByRole('button', { name: /Intake consistency/ }).click();
  await desktop.getByRole('tab', { name: 'Options', exact: true }).click();
  const ratingDown = desktop.getByRole('button', { name: 'Decrease minimum value', exact: true });
  const ratingUp = desktop.getByRole('button', { name: 'Increase minimum value', exact: true });
  await ratingDown.click();
  assert.equal(await ratingDown.isDisabled(), true, 'Magnolia minus button stops at zero');
  await desktop.getByLabel('minimum value: 0', { exact: true }).waitFor();
  await ratingUp.click();
  await desktop.getByLabel('minimum value: 1', { exact: true }).waitFor();
  await desktop.getByRole('switch', { name: 'Required' }).click();
  await desktop.getByRole('button', { name: 'Preview question', exact: true }).click();
  await desktop.getByText('Rating · Optional', { exact: true }).waitFor();
  const rating = desktop.getByRole('slider', { name: 'Rating', exact: true });
  assert.ok(await rating.evaluate(track => {
    const slot = track.parentElement.parentElement.getBoundingClientRect();
    const bounds = track.getBoundingClientRect();
    return bounds.width > 240 && Math.abs(bounds.left - slot.left) < 1 && Math.abs(bounds.right - slot.right) < 1;
  }), 'rating slider fills the question card');
  assert.equal(await desktop.getByRole('heading', { name: 'Question preview', exact: true }).count(), 0);
  await desktop.getByRole('button', { name: 'Dismiss question preview', exact: true }).click({ position: { x: 8, y: 8 } });
  await desktop.getByText('Rating · Optional', { exact: true }).waitFor({ state: 'hidden' });
  await desktop.getByRole('button', { name: 'Back', exact: true }).last().click();
  await desktop.getByRole('button', { name: 'Preview form' }).click();
  await desktop.getByText('Form Preview', { exact: true }).waitFor();
  await desktop.getByRole('slider', { name: 'Rating', exact: true }).waitFor();
  assert.equal(await desktop.getByRole('button', { name: 'Dismiss form preview', exact: true }).count(), 0);
  await desktop.getByRole('button', { name: 'Back', exact: true }).last().click();
  await desktop.getByText('Form Preview', { exact: true }).waitFor({ state: 'hidden' });
  await desktop.getByRole('button', { name: 'Form settings', exact: true }).click();
  const exportedForm = JSON.parse(await download(
    desktop.getByRole('button', { name: 'Export form data', exact: true }), 'Sample pit scouting.json'));
  assert.equal(exportedForm.id, 'preview-pit-form');
  assert.equal(exportedForm.questions[0].title, 'Intake consistency');
  assert.deepEqual(exportedForm.responses, []);

  await desktop.getByRole('button', { name: /^Picklists/ }).first().click();
  await desktop.getByRole('button', { name: 'Picklists', exact: true }).last().click();
  await desktop.getByText('Sample alliance picks', { exact: true }).click();
  await desktop.getByRole('button', { name: 'Picklist settings', exact: true }).click();
  const picklist = await download(desktop.getByText('Export as CSV', { exact: true }), 'Sample alliance picks.csv');
  assert.equal(picklist, 'Rank,Team,Name,Score\r\n1,9902,Demo Circuits,\r\n2,9903,Demo Mechanics,\r\n3,9904,Demo Switchbacks,');

  await desktop.getByRole('button', { name: 'Back', exact: true }).last().click();
  await desktop.getByText('Sample weighted ranking', { exact: true }).click();
  const table = desktop.getByRole('table', { name: 'Picklist rankings' });
  await table.getByRole('columnheader', { name: 'Total Points Contribution' }).waitFor();
  const leading = table.getByRole('row', { name: /Demo Circuits/ });
  assert.deepEqual(await leading.getByRole('cell').allTextContents(), ['1', '4.75', '3.5', '0', '0.75', '0.5', '0', '0']);
  const unscored = table.getByRole('row', { name: /Demo Switchbacks/ });
  assert.deepEqual(await unscored.getByRole('cell').allTextContents(), ['3', '—', '—', '—', '—', '—', '—', '—']);

  await desktop.setViewportSize({ width: 820, height: 900 });
  const scroller = desktop.getByRole('region', { name: 'Picklist comparison' });
  const pinned = await scroller.evaluate(el => {
    // Measure relative to the table's viewport. The whole route may still slide into place.
    const headers = Array.from(el.querySelectorAll('thead th'));
    const offsets = () => headers.map(header => header.getBoundingClientRect().left - el.getBoundingClientRect().left);
    el.scrollLeft = 0;
    const initial = offsets();
    el.scrollLeft = el.scrollWidth;
    return { scroll: el.scrollLeft, initial, after: offsets(), rankWidth: headers[0].getBoundingClientRect().width };
  });
  assert.ok(pinned.scroll > 0, 'metric columns can scroll within the table');
  assert.ok(pinned.after.slice(0, 2).every((x, i) => Math.abs(x - pinned.initial[i]) < 1), 'rank and team stay pinned');
  assert.ok(Math.abs(pinned.after[1] - pinned.after[0] - pinned.rankWidth) < 1, 'pinned columns remain adjacent');
  assert.ok(pinned.after.at(-1) < pinned.initial.at(-1), 'metric columns move independently of rank and team');
  assert.equal(await desktop.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await desktop.setViewportSize({ width: 1280, height: 900 });
  await desktop.getByRole('button', { name: 'Picklist settings', exact: true }).click();
  await desktop.getByText('Search teams', { exact: true }).click();
  await desktop.getByRole('textbox', { name: 'Search teams' }).fill('9904');
  await leading.waitFor({ state: 'hidden' });
  assert.equal(await unscored.getByRole('cell').first().textContent(), '3');
  await unscored.getByRole('button', { name: /9904 Demo Switchbacks/ }).click();
  await desktop.getByText('Weighted Score', { exact: true }).waitFor();
  await desktop.getByText('No metric breakdowns available', { exact: true }).waitFor();

  await desktop.getByRole('button', { name: /^Strategy/ }).first().click();
  await desktop.getByRole('button', { name: 'Strategy overview', exact: true }).click();
  await desktop.getByRole('button', { name: 'Predicted Qualification Rankings', exact: true }).click();
  await desktop.getByText('Predicted Rankings', { exact: true }).waitFor();
  await desktop.getByText('24 RP / 8 QM', { exact: false }).waitFor();
  await desktop.getByRole('tab', { name: 'Record', exact: true }).click();
  await desktop.getByText('6–2–0', { exact: true }).waitFor();
  await desktop.getByRole('button', { name: 'Back', exact: true }).last().click();
  await desktop.getByText('Export Data', { exact: true }).click();
  assert.equal(await desktop.getByRole('radio', { name: 'By team and match', exact: true }).count(), 0);
  await desktop.getByRole('radio', { name: 'By team', exact: true }).click();
  const exportButton = desktop.getByRole('button', { name: 'Export Data', exact: true }).last();
  await exportButton.hover();
  assert.equal(await exportButton.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(66, 66, 66)', 'hover uses neutral gray');
  const csv = await download(exportButton, '2026preview-csvplain-all.csv');
  assert.equal(csv, 'Team,Fuel\r\n9901,17\r\n');
  await desktop.getByRole('button', { name: /^Scouting/ }).first().click();
  await desktop.getByRole('button', { name: 'Shifts', exact: true }).click();
  const floatingGeometry = async (id, name) => {
    const footer = desktop.getByTestId(id);
    const button = footer.getByRole('button', { name, exact: true });
    await button.waitFor();
    assert.equal(await footer.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
    await desktop.waitForFunction(({ id, width }) => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      return el?.offsetWidth === width;
    }, { id, width: 393 });
    const clearance = await footer.evaluate(el => Number.parseFloat(getComputedStyle(el).bottom));
    assert.equal(clearance, 10, name + ' floats 10px above the page edge');
    return button.evaluate(el => ({ width: el.offsetWidth, height: el.offsetHeight }));
  };
  await desktop.setViewportSize({ width: 393, height: 852 });
  const addShiftBounds = await floatingGeometry('add-shift-footer', 'Add Shift');

  await desktop.getByRole('button', { name: /Matches 11–14/ }).click();
  const blue1 = desktop.getByTestId('shift-station-3');
  const blue2 = desktop.getByTestId('shift-station-4');
  const sampleScout = blue1.getByRole('button', { name: 'Move Sample Scout', exact: true });
  await sampleScout.waitFor();
  const saveShiftBounds = await floatingGeometry('save-shift-footer', 'Save Shift');
  for (const key of ['width', 'height']) {
    assert.ok(Math.abs(saveShiftBounds[key] - addShiftBounds[key]) < 1,
      'Add Shift and Save Shift use the same floating position and size');
  }

  const longName = blue1.getByText('Demo ExtremelyLongScoutSurnameThatMustNotWrap', { exact: true });
  // Read both boxes in the same animation frame; sequential protocol reads
  // can compare the departing and settled positions of the animated scene.
  const paired = () => desktop.waitForFunction(() => {
    const blue = document.querySelector('[data-testid="shift-station-3"]')?.getBoundingClientRect();
    const red = document.querySelector('[data-testid="shift-station-0"]')?.getBoundingClientRect();
    return !!blue?.width && !!red?.width && blue.right <= red.left + 1 && Math.abs(blue.top - red.top) < 1;
  }, undefined, { timeout: 4000 });
  await paired();
  assert.equal(await blue2.getByRole('button').count(), 0);
  await desktop.setViewportSize({ width: 393, height: 852 });
  await paired();
  assert.ok((await blue2.boundingBox()).height >= 78, 'empty station has a larger target');
  const { tileHeight, avatarWidth, avatarHeight } = await sampleScout.evaluate(tile => {
    const avatar = tile.firstElementChild.getBoundingClientRect();
    return { tileHeight: tile.getBoundingClientRect().height, avatarWidth: avatar.width, avatarHeight: avatar.height };
  });
  assert.ok(tileHeight >= 55 && Math.abs(avatarWidth / tileHeight - 30 / 46) < 0.02,
    'assignment cards and avatar scale together');
  assert.equal(avatarWidth, avatarHeight, 'avatar stays round');
  assert.ok(await longName.evaluate(el => {
    const style = getComputedStyle(el);
    return style.whiteSpace === 'nowrap' && style.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth;
  }), 'long scout names truncate on one line');
  assert.equal(await desktop.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await sampleScout.press('Enter');
  await desktop.getByRole('button', { name: 'Blue 2', exact: true }).click();
  await blue2.getByRole('button', { name: 'Move Sample Scout', exact: true }).waitFor();
  assert.equal(await sampleScout.count(), 0);
  assert.equal(await blue1.getByRole('button').count(), 1);
  await desktop.setViewportSize({ width: 1280, height: 900 });
  const dragScout = blue2.getByRole('button', { name: 'Move Sample Scout', exact: true });
  await dragScout.hover();
  const [source, target] = await Promise.all([dragScout.boundingBox(), blue1.boundingBox()]);
  await desktop.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await desktop.mouse.down();
  await desktop.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
  await desktop.mouse.up();
  await sampleScout.waitFor();
  assert.equal(await blue2.getByRole('button').count(), 0);
  await desktop.getByRole('button', { name: 'Account settings' }).click();
  await desktop.getByText('Settings', { exact: true }).waitFor();
  await desktop.getByRole('button', { name: 'Legal', exact: true }).click();
  await desktop.getByRole('button', { name: 'Privacy Policy', exact: true }).waitFor();
  await desktop.getByText('Terms of Service', { exact: true }).waitFor();
  await desktop.getByText('Not available', { exact: true }).waitFor();
  await desktop.getByRole('button', { name: 'Third-party licenses', exact: true }).click();
  const licenseSearch = desktop.getByPlaceholder('Search licenses');
  await licenseSearch.fill('@auth0/spa-js');
  await desktop.getByText('No matching licenses', { exact: true }).waitFor();
  await licenseSearch.fill('@auth0/auth0-spa-js');
  await desktop.getByRole('button', { name: /^@auth0\/auth0-spa-js/ }).click();
  await desktop.getByRole('heading', { name: '@auth0/auth0-spa-js', exact: true }).waitFor();
  await desktop.getByText(/Permission is hereby granted/).waitFor();
  await desktop.getByRole('button', { name: 'Back', exact: true }).click();
  assert.equal(await licenseSearch.inputValue(), '@auth0/auth0-spa-js');
  await desktop.getByRole('button', { name: 'Back', exact: true }).click();
  await desktop.getByRole('button', { name: 'Privacy Policy', exact: true }).waitFor();
  await desktop.getByRole('button', { name: 'Back', exact: true }).click();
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
  phone.on('pageerror', error => errors.push(error.message));
  await phone.goto(origin);
  await phone.getByRole('tab', { name: 'Home' }).waitFor();
  assert.equal(await phone.getByRole('button', { name: 'Lovat home' }).count(), 0);
  await phone.getByRole('tab', { name: 'Picklists' }).click();
  await phone.getByRole('button', { name: 'Create picklist', exact: true }).click();
  const weight = phone.getByRole('slider', { name: 'Total Points', exact: true });
  await weight.waitFor();
  // Mobile Chromium can ignore mouse clicks on a touch responder.
  await weight.scrollIntoViewIfNeeded();
  const weightTrack = await weight.boundingBox();
  const listName = await phone.getByRole('textbox', { name: 'Name', exact: true }).boundingBox();
  assert.ok(weightTrack && listName);
  assert.ok(weightTrack.width > 240 && Math.abs(weightTrack.x - listName.x) < 2
    && Math.abs(weightTrack.x + weightTrack.width - listName.x - listName.width) < 2,
  'picklist slider reaches both edges of the form');
  await phone.touchscreen.tap(weightTrack.x + weightTrack.width * 0.98, weightTrack.y + weightTrack.height / 2);
  await phone.getByText('10x', { exact: true }).waitFor();
  await phone.getByRole('button', { name: 'Back', exact: true }).last().click();
  await phone.getByText('Sample weighted ranking', { exact: true }).click();
  await phone.getByText('4.75', { exact: true }).waitFor();
  assert.equal(await phone.getByRole('table', { name: 'Picklist rankings' }).count(), 0);
  await phone.getByRole('button', { name: 'Back', exact: true }).last().click();
  await phone.getByRole('tab', { name: 'Strategy' }).click();
  await phone.getByText('Match Predictor', { exact: true }).waitFor();
  const matchPlans = phone.getByRole('button', { name: /^Match Plans/ });
  assert.match(await matchPlans.innerText(), /Q12/);
  assert.doesNotMatch(await matchPlans.innerText(), /Qualification/);
  await matchPlans.click();
  await phone.getByRole('button', { name: 'Qualification 12', exact: true }).click();
  const lineup = phone.getByTestId('strategy-lineup-team');
  await lineup.first().waitFor();
  assert.equal(await lineup.count(), 6);
  await phone.getByTestId('match-scorebug-final').getByLabel('Red official score: 142', { exact: true }).waitFor();
  assert.equal(await phone.getByText('Predicted Fuel', { exact: true }).filter({ visible: true }).count(), 0);
  for (const chip of await lineup.all()) assert.ok((await chip.boundingBox()).height <= 54, 'lined-up team cards stay compact');
  await phone.getByRole('button', { name: 'Back', exact: true }).last().click();
  await phone.getByRole('button', { name: 'Back', exact: true }).last().click();
  await phone.getByRole('button', { name: 'Alliance Viewer', exact: true }).click();
  async function pickTeams(numbers) {
    for (const number of numbers) {
      await phone.getByRole('button', { name: 'Choose team', exact: true }).first().click();
      await phone.getByRole('button', { name: 'Team ' + number, exact: true }).click();
    }
  }
  await pickTeams([9901, 9902, 9903]);
  await phone.getByText('147', { exact: true }).waitFor();
  await phone.getByText('92', { exact: true }).waitFor();
  await phone.getByText('Average Fuel Output', { exact: true }).waitFor();
  await phone.getByText('134', { exact: true }).waitFor();
  await phone.getByText('42 s', { exact: true }).waitFor();
  await phone.getByText('0 s', { exact: true }).waitFor();
  await phone.getByRole('button', { name: 'Back', exact: true }).last().click();
  await phone.getByRole('button', { name: 'Match Predictor', exact: true }).click();
  await pickTeams([9901, 9902, 9903, 9904, 9905, 9906]);
  const predictorBug = phone.getByTestId('match-scorebug-forecast');
  await predictorBug.getByLabel('Red predicted score: 138', { exact: true }).waitFor();
  await predictorBug.getByLabel('Blue win chance 42%', { exact: true }).waitFor();
  assert.equal((await predictorBug.boundingBox()).height, 41);
  await phone.getByRole('button', { name: 'Back', exact: true }).last().click();
  await phone.getByRole('button', { name: 'Match Predictor', exact: true }).click();
  await pickTeams([9902, 9901, 9903, 9905, 9904, 9906]);
  await phone.getByText('Not enough scouting data for a prediction', { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  console.log('Wide: sidebar, schedule search, Team Lookup score scrubber and metric rankings, form preview, picklist comparison, shift assignment, local CSV/JSON downloads, settings and tablet resizing; phone: dock, picklists, strategy and fit. No external requests.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
