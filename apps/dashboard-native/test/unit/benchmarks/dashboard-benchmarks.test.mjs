import assert from 'node:assert/strict';
import test from 'node:test';
import { dashboardCases } from '../../../scripts/benchmarks/dashboard-cases.mjs';
import { measure, summarize } from '../../../scripts/benchmarks/runner.mjs';

test('benchmark summarizes batch timings without mutating samples', () => {
  const samples = [9, 1, 5, 3];
  assert.deepEqual(summarize(samples), { medianMs: 4, p95Ms: 9 });
  assert.deepEqual(samples, [9, 1, 5, 3]);
  assert.equal(summarize(Array.from({ length: 20 }, (_, i) => i + 1)).p95Ms, 19);
  assert.throws(() => summarize([]), RangeError);
});

test('benchmark excludes warmup and divides elapsed batch time by operations', () => {
  const timestamps = [0, 4, 10, 18, 25, 37];
  const calls = [];
  const result = measure(i => { calls.push(i); return i; },
    { samples: 3, iterations: 2, warmup: 3 }, () => timestamps.shift());
  assert.deepEqual(calls, [0, 1, 2, 0, 1, 0, 1, 0, 1]);
  assert.deepEqual(result, { medianMs: 4, p95Ms: 6, checksum: 3 });
  assert.throws(() => measure(() => 1, { samples: 1, iterations: 0, warmup: 0 }), RangeError);
});

test('synthetic workloads exercise real feature logic and have consistent results', () => {
  assert.deepEqual(Object.fromEntries(dashboardCases.map(({ id, run }) => [id, run(0)])), {
    'schedule-search': 15,
    'scouting-coverage': 143,
    'team-score-history': 12,
    'picklist-rank': 100,
    'picklist-search': 1,
  });
});
