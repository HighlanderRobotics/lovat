import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterSchedule, matchHasTeam } from '../../../src/features/competition/schedule-filter.ts';

const rows = [
  { key: '2026demo_qm56', label: 'Qualification 56', red: [{ number: 8033 }], blue: [{ number: 9901 }] },
  { key: '2026demo_qm57', label: 'Qualification 57', red: [{ number: 9997 }], blue: [{ number: 8033 }] },
  { key: '2026demo_em1', label: 'Elimination 1', red: [{ number: 8033 }], blue: [{ number: 5940 }] },
];
const keys = rows => rows.map(row => row.key);

test('schedule filtering combines level and team on either alliance while preserving source order', () => {
  assert.deepEqual(keys(filterSchedule(rows, 'All', '', 8033)), keys(rows));
  assert.deepEqual(keys(filterSchedule(rows, 'Eliminations', '', 8033)), ['2026demo_em1']);
  assert.deepEqual(filterSchedule(rows, 'Eliminations', '', 9901), []);
  assert.equal(matchHasTeam(rows[1], 8033), true);
});

test('schedule search matches labels or partial team numbers without narrowing team scope accidentally', () => {
  assert.deepEqual(keys(filterSchedule(rows, 'Qualifiers', '  QUALIFICATION 57 ')), ['2026demo_qm57']);
  assert.deepEqual(keys(filterSchedule(rows, 'All', ' 99 ', 8033)), ['2026demo_qm56', '2026demo_qm57']);
  assert.deepEqual(filterSchedule(rows, 'All', '8033', 5940), [rows[2]]);
});
