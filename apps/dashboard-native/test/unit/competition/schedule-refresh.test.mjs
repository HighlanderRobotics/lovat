import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError, NetworkError } from '../../../src/lib/request-error.ts';
import { beginSchedule, confirmSchedule, failSchedule, scheduleForScope } from '../../../src/features/competition/schedule-refresh.ts';

const original = [{ key: 'event_qm1', label: 'Qualification 1', number: 1, qualification: true, phase: 'Completed',
  scouted: true, red: [{ number: 101, scouters: [{ name: 'Private scout', scouted: true }], externalReports: 7 }],
  blue: [{ number: 102, scouters: [], externalReports: 3 }],
  scores: { red: { score: 50, rankingBonuses: [true, false], privateMetadata: 'never retain' }, blue: { score: 40 } } }];
const loaded = () => confirmSchedule(beginSchedule(undefined, 'scope', 1), 'scope', 1, original);

test('refresh and network failure keep only the last confirmed public match details', () => {
  const queued = beginSchedule(loaded(), 'scope', 2);
  assert.equal(queued.loading, true);
  assert.equal(queued.unconfirmed, true);
  assert.equal(queued.data[0].scouted, false);
  assert.deepEqual(queued.data[0].red[0], { number: 101, scouters: [], externalReports: 0 });
  assert.equal(queued.data[0].scores.red.score, 50);
  assert.equal(JSON.stringify(queued).includes('Private scout'), false);
  assert.equal(JSON.stringify(queued).includes('never retain'), false);
  const offline = failSchedule(queued, 'scope', 2, new NetworkError('offline'));
  assert.equal(offline.stale, true);
  assert.equal(offline.loading, false);
  assert.deepEqual(offline.data, queued.data);
  const pending = beginSchedule(offline, 'scope', 3);
  assert.equal(pending.stale, true);
  const backOnline = confirmSchedule(pending, 'scope', 3, original);
  assert.equal(backOnline.unconfirmed, undefined);
  assert.equal(backOnline.data[0].red[0].scouters[0].name, 'Private scout');
});

test('an authorization error or a permanent failure erases all retained reads', () => {
  for (const status of [400, 401, 403, 404]) {
    const result = failSchedule(beginSchedule(loaded(), 'scope', 2), 'scope', 2, new ApiError(status, 'Rejected'));
    assert.equal(result.publicSnapshot, undefined);
    assert.equal(result.data, undefined);
    assert.equal(result.denied, status === 401 || status === 403);
    assert.equal(result.error, 'Rejected');
  }
  assert.equal(failSchedule(beginSchedule(loaded(), 'scope', 2), 'scope', 2, new ApiError(503, 'Unavailable')).stale, true);
  assert.equal(failSchedule(beginSchedule(undefined, 'scope', 1), 'scope', 1, new NetworkError('offline')).data, undefined);
});

test('new scope and newer requests exclude results from earlier requests', () => {
  const current = beginSchedule(loaded(), 'other event or actor', 3);
  assert.equal(current.data, undefined);
  assert.equal(scheduleForScope(loaded(), 'other event or actor'), undefined);
  assert.equal(scheduleForScope(loaded(), null), undefined);
  assert.strictEqual(confirmSchedule(current, 'scope', 1, original), current);
  assert.strictEqual(confirmSchedule(current, 'other event or actor', 2, original), current);
  assert.strictEqual(failSchedule(current, 'scope', 1, new ApiError(401, 'Late failure')), current);
});
