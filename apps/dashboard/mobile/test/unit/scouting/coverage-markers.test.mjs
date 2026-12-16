import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stationCoverage } from '../../../src/features/scouting/coverage-markers.ts';

test('station coverage distinguishes submitted, missing and unassigned reports', () => {
  const station = stationCoverage([{ name: 'Scout A', scouted: true }, { name: 'Scout B', scouted: false }], 1);
  assert.deepEqual(station.shown, ['⊙', '⊖']);
  assert.equal(station.label, 'Scout A: submitted, Scout B: not submitted. 1 external report');
  assert.deepEqual(stationCoverage([]), { shown: ['◌'], label: 'Unassigned', reportCount: 0 });
});

test('overflow keeps each scout in the accessibility description', () => {
  const station = stationCoverage(['A', 'B', 'C'].map(name => ({ name, scouted: false })), 2);
  assert.deepEqual(station.shown, ['⊖', '+2']);
  assert.match(station.label, /C: not submitted\. 2 external reports/);
});
