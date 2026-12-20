import assert from 'node:assert/strict';
import test from 'node:test';
import { loadView } from '../../../src/lib/data/load-view.ts';

const snapshot = { key: 'session-a/match-14', request: 0, value: ['report'] };
test('same-scope refresh keeps rows visible without a loading placeholder', () => {
  assert.deepEqual(loadView(snapshot, snapshot.key, 1, true), {
    data: ['report'], error: undefined, loading: false, refreshing: true,
  });
  assert.equal(loadView(snapshot, snapshot.key, 1, false).data, undefined);
});

test('new route or account never sees the old result, and a failed refresh removes it', () => {
  for (const key of ['session-a/match-15', 'session-b/match-14', null]) {
    assert.equal(loadView(snapshot, key, 1, true).data, undefined);
  }
  const rejected = loadView({ key: snapshot.key, request: 1, error: 'Forbidden' }, snapshot.key, 1, true);
  assert.deepEqual(rejected, { data: undefined, error: 'Forbidden', loading: false, refreshing: false });
});
