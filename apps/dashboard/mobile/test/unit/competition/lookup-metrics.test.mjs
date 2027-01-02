import assert from 'node:assert/strict';
import { test } from 'node:test';
import { breakdownSegments, lookupMetricGroups } from '../../../src/features/competition/lookup-metrics.ts';

test('lookup uses the ranked scoped value and distinguishes missing samples from actual zero', () => {
  const groups = lookupMetricGroups({ totalPoints: 99, autoPoints: 0, teleopPoints: 0, accuracy: null }, '2026', 8033, {
    totalPoints: [{ team: 8033, rank: 2, value: 97 }],
    autoPoints: [{ team: 8033, rank: 4, value: 0 }],
    teleopPoints: [],
  });
  assert.deepEqual(groups.map(group => [group.label, group.items.map(item => [item.id, item.value])]), [
    ['Scoring', [['totalPoints', 97], ['autoPoints', 0]]],
  ]);
});

test('unknown seasons and categories render numeric metrics from the payload', () => {
  const groups = lookupMetricGroups({ traversal: { elapsedSeconds: 2, unsupported: null }, fouls: 1 }, '2027', 8033);
  assert.deepEqual(groups, [
    { label: 'Traversal', items: [{ id: 'elapsedSeconds', label: 'Elapsed Seconds', value: 2 }] },
    { label: 'More metrics', items: [{ id: 'fouls', label: 'Fouls', value: 1 }] },
  ]);
});

test('breakdowns retain ratios and exclude missing or zero-size segments', () => {
  assert.deepEqual(breakdownSegments({ TRUE: 3, FALSE: 1, MISSING: null, EMPTY: 0 }), [
    { id: 'TRUE', label: 'Yes', percent: 75 },
    { id: 'FALSE', label: 'No', percent: 25 },
  ]);
});

test('no-show count is not a weighted or ranked performance metric', () => {
  assert.deepEqual(lookupMetricGroups({ noShows: 2 }, '2026', 8033), []);
});
