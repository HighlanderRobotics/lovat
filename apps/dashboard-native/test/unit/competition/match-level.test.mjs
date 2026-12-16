import assert from 'node:assert/strict';
import { test } from 'node:test';
import { includesScheduleMatch } from '../../../src/features/competition/match-level.ts';

test('playoff schedules never mistake practice matches for eliminations', () => {
  const keys = ['2026casnf_qm54', '2026casnf_em1', '2026casnf_pm1'];
  assert.deepEqual(keys.filter(key => includesScheduleMatch('Eliminations', key)), [keys[1]]);
  assert.deepEqual(keys.filter(key => includesScheduleMatch('Qualifiers', key)), [keys[0]]);
  assert.deepEqual(keys.filter(key => includesScheduleMatch('All', key)), keys);
});
