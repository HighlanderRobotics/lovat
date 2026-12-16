import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scannerCanRead } from '../../../src/features/scouting/scanner-lifecycle.ts';

test('QR camera requires the active route, foreground app and granted permission', () => {
  assert.equal(scannerCanRead(true, 'active', true), true);
  assert.equal(scannerCanRead(false, 'active', true), false);
  assert.equal(scannerCanRead(true, 'active', false), false);
  for (const state of ['inactive', 'background', 'unknown', 'extension', null, undefined]) {
    assert.equal(scannerCanRead(true, state, true), false, String(state));
  }
});
