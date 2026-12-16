import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatStatistic } from '../../../src/lib/format-statistic.ts';

test('summary statistics distinguish missing values from zero and round to one decimal', () => {
  assert.equal(formatStatistic(null), '—');
  assert.equal(formatStatistic(), '—');
  assert.equal(formatStatistic(0), '0');
  assert.equal(formatStatistic(-12.375), (-12.4).toLocaleString());
  assert.equal(formatStatistic(1234), (1234).toLocaleString());
});
