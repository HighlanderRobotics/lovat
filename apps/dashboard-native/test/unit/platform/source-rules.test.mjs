import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeSources, includesSource, sameSources, toggleSource } from '../../../src/features/settings/source-rules.ts';

test('unchecking one team under Select all preserves access to teams outside the current roster', () => {
  const original = { mode: 'EXCLUDE', items: [] };
  const scoped = toggleSource(original, 8033);
  assert.deepEqual(scoped, { mode: 'EXCLUDE', items: [8033] });
  assert.equal(includesSource(scoped, 8033), false);
  assert.equal(includesSource(scoped, 9999), true);
  assert.equal(sameSources(toggleSource(scoped, 8033), original), true);
});

test('including and excluding the same sources are different rules', () => {
  assert.equal(sameSources({ mode: 'INCLUDE', items: [254, 8033, 8033] }, { mode: 'INCLUDE', items: [8033, 254] }), true);
  assert.equal(sameSources({ mode: 'EXCLUDE', items: [254] }, { mode: 'INCLUDE', items: [254] }), false);
});

test('source summaries respect the rule and pluralize singular exceptions', () => {
  const summary = rule => describeSources(rule, 'team', number => 'Team ' + number);
  assert.equal(summary({ mode: 'EXCLUDE', items: [8033] }), 'All except 1 team');
  assert.equal(summary({ mode: 'INCLUDE', items: [8033] }), 'Team 8033');
  assert.equal(summary({ mode: 'INCLUDE', items: [8033, 254] }), '2 teams');
  assert.equal(summary({ mode: 'EXCLUDE', items: [] }), 'All');
  assert.equal(summary({ mode: 'INCLUDE', items: [] }), 'None');
});
