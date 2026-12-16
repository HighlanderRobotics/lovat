import assert from 'node:assert/strict';
import { test } from 'node:test';
import { showWideNavigation, wideRailWidth } from '../../../src/lib/navigation/wide-navigation.ts';

test('the wide rail leaves phone and split-view widths on bottom navigation', () => {
  assert.equal(showWideNavigation(393, { name: 'root', tab: 'Home' }), false);
  assert.equal(showWideNavigation(744, { name: 'settings' }), false);
  assert.equal(showWideNavigation(768, { name: 'root', tab: 'Scouting' }), true);
  assert.ok(768 - wideRailWidth >= 550);
});

test('immersive whiteboards and QR capture reserve the entire wide canvas', () => {
  for (const name of ['match-board', 'quick-board', 'report-scanner']) assert.equal(showWideNavigation(1024, { name }), false);
});
