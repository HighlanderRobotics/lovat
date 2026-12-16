import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInFlight } from '../../../src/lib/data/in-flight.ts';

const flag = () => new AbortController();

test('same-key readers reuse only a pending request, not its completed value', async () => {
  const calls = [];
  const reader = createInFlight(async (key) => (calls.push(key), calls.length));
  const a = reader.read('red1=1&blue1=2', flag().signal);
  const b = reader.read('red1=1&blue1=2', flag().signal);
  assert.deepEqual(await Promise.all([a, b]), [1, 1]);
  assert.equal(await reader.read('red1=1&blue1=2', flag().signal), 2);
  assert.deepEqual(await Promise.all([
    reader.read('red1=1&blue1=2', flag().signal),
    reader.read('red1=2&blue1=1', flag().signal),
  ]), [3, 4]);
});

test('one cancelled subscriber does not drop the other; the last cancellation stops transport', async () => {
  let resolve;
  let underlying;
  const reader = createInFlight((_, signal) => new Promise(done => { underlying = signal; resolve = done; }));
  const first = flag(), second = flag();
  const a = reader.read('match', first.signal);
  const b = reader.read('match', second.signal);
  await Promise.resolve();
  const aCancelled = assert.rejects(a, { name: 'AbortError' });
  first.abort();
  await aCancelled;
  assert.equal(underlying.aborted, false);
  resolve(47);
  assert.equal(await b, 47);

  const last = flag();
  const c = reader.read('match', last.signal);
  await Promise.resolve();
  const cCancelled = assert.rejects(c, { name: 'AbortError' });
  last.abort();
  await cCancelled;
  assert.equal(underlying.aborted, true);
  resolve(99);
});

test('scope reset never serves an old response; failures and already-aborted requests do not stick', async () => {
  const pending = [];
  const reader = createInFlight((key, signal) => new Promise((resolve, reject) => pending.push({ key, signal, resolve, reject })));
  const old = reader.read('match', flag().signal);
  await Promise.resolve();
  const oldCancelled = assert.rejects(old, { name: 'AbortError' });
  reader.clear();
  await oldCancelled;
  assert.equal(pending[0].signal.aborted, true);

  const next = reader.read('match', flag().signal);
  await Promise.resolve();
  pending[0].resolve('old');
  await Promise.resolve();
  const other = reader.read('match', flag().signal);
  await Promise.resolve();
  assert.equal(pending.length, 2);
  const failures = Promise.all([assert.rejects(next, /no data/), assert.rejects(other, /no data/)]);
  pending[1].reject(new Error('no data'));
  await failures;

  const stopped = flag();
  stopped.abort();
  await assert.rejects(reader.read('match', stopped.signal), { name: 'AbortError' });
  assert.equal(pending.length, 2);
  const retry = reader.read('match', flag().signal);
  await Promise.resolve();
  assert.equal(pending.length, 3);
  pending[2].resolve('new');
  assert.equal(await retry, 'new');
});
