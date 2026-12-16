import test from 'node:test';
import assert from 'node:assert/strict';
import { chartIndex, qualificationRecord, qualificationScores } from '../../../src/features/competition/qualification-scores.ts';

function match(number, updates = {}) {
  return { key: '2026example_qm' + number, label: 'Qualification ' + number, number, qualification: true,
    phase: 'Completed', red: [{ number: 8033 }], blue: [{ number: 9999 }],
    scores: { red: { score: 0 }, blue: { score: 20 } }, ...updates };
}

test('qualification chart uses official scores from the selected team perspective, including zero', () => {
  const scores = qualificationScores([match(2, { red: [{ number: 9999 }], blue: [{ number: 8033 }] }), match(1)], 8033);
  assert.deepEqual(scores.map(row => [row.number, row.alliance, row.opponent]), [[1, 0, 20], [2, 20, 0]]);
});

test('qualification chart excludes predictions, playoffs, incomplete and ambiguous scores', () => {
  assert.deepEqual(qualificationScores([
    match(1, { phase: 'In progress' }), match(2, { phase: 'Upcoming' }), match(3, { qualification: false }),
    match(4, { scores: { red: { score: 20 }, blue: { score: null } } }),
    match(5, { scores: { red: { score: 20 }, blue: { score: -1 } } }),
    match(6, { blue: [{ number: 8033 }] }), match(7, { red: [] }),
  ], 8033), []);
});

test('qualification record requires a complete and consistent official result', () => {
  const row = { teamNumber: 8033, value: 2, includedMatches: 5, record: { wins: 2, losses: 2, ties: 1 } };
  assert.equal(qualificationRecord(row), '2-2-1');
  assert.equal(qualificationRecord({ ...row, value: 0, includedMatches: 1, record: { wins: 0, losses: 1, ties: 0 } }), '0-1-0');
  for (const update of [{ includedMatches: undefined }, { includedMatches: 0 }, { includedMatches: 7 }, { record: null },
    { value: null }, { record: { wins: -1, losses: 5, ties: 1 } }]) {
    assert.equal(qualificationRecord({ ...row, ...update }), null);
  }
});

test('chart position clamps to endpoints, respects the plotted margin, and works with one match', () => {
  assert.deepEqual([0, .1, .39, .60, .84, 1].map(fraction => chartIndex(fraction, .15, .85, 4)), [0, 0, 1, 2, 3, 3]);
  assert.equal(chartIndex(.6, .15, .85, 1), 0);
});
