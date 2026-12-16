import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportMatchLabel } from '../../../src/features/scouting/report-match-label.ts';

test('report title uses the match key without its scout-station suffix', () => {
  assert.equal(reportMatchLabel('2026example_qm124_5'), 'Q124');
  assert.equal(reportMatchLabel('2026example_sf2m1_0'), 'SF2M1');
  assert.equal(reportMatchLabel('not a match'), undefined);
});
