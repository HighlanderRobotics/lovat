import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MatchTrackerController, nextTrackerMatch } from '../../../src/features/match-tracker/match-tracker-state.ts';

const event = { key: '2026casnf', name: 'San Francisco' };
const match = (suffix, phase, red, blue, key = event.key) => ({
  key: key + '_' + suffix, label: suffix, phase, red: red.map(number => ({ number })), blue: blue.map(number => ({ number })),
});
const next = match('qm55', 'Upcoming', [254, 1, 2], [8033, 3, 4]);
const target = { scope: 'account-event-team', content: nextTrackerMatch(event, [next], 8033) };

function fake() {
  const state = { record: null, instances: [], started: 0, ended: [], updates: [] };
  const ports = {
    instances: () => state.instances,
    start: (content, stale) => {
      const id = String(++state.started);
      state.updates.push([content, stale.getTime()]);
      const item = { getId: () => id, end: async () => {
        state.ended.push(id);
        state.instances = state.instances.filter(value => value !== item);
      }, update: async (update, date) => state.updates.push([update, date.getTime()]) };
      state.instances.push(item);
      return item;
    },
    read: async () => state.record,
    write: async value => { state.record = value; },
    now: () => 1000,
  };
  return { state, ports };
}

test('tracker uses only upcoming matches of the selected event and actual alliance order', () => {
  const otherEvent = match('qm1', 'Upcoming', [8033], [1], '2026other');
  const practice = match('pm1', 'Upcoming', [8033], [1]);
  const current = match('qm54', 'In progress', [1], [2]);
  const value = nextTrackerMatch(event, [otherEvent, practice, current, next], 8033);
  assert.deepEqual(value, { eventName: 'San Francisco', team: 8033, matchLabel: 'qm55', allianceName: 'Blue',
    partners: '3 · 4', opponents: '254 · 1 · 2', confirmedCurrent: 'qm54' });
  assert.equal(nextTrackerMatch(event, [next], 9512), null);
  assert.equal(target.content.confirmedCurrent, null);
});

test('start is explicit, relaunch recovers the same activity, and a dismissed tracker stays dismissed', async () => {
  const { state, ports } = fake();
  const controller = new MatchTrackerController(ports);
  assert.equal(await controller.run(target), false);
  assert.equal(await controller.run(target, 'start'), true);
  assert.equal(state.started, 1);
  assert.equal(state.updates[0][1], 301000);
  const restart = new MatchTrackerController(ports);
  assert.equal(await restart.run(target), true);
  assert.equal(state.started, 1);
  state.instances = [];
  assert.equal(await restart.run(target), false);
  assert.equal(await restart.run(target, 'start'), true);
  assert.equal(state.started, 2);
});

test('refresh with unknown schedule retains a tracker, but an event change or sign-out ends it', async () => {
  const { state, ports } = fake();
  const controller = new MatchTrackerController(ports);
  await controller.run(target, 'start');
  assert.equal(await controller.run({ ...target, content: undefined }), true);
  assert.equal(await controller.run({ scope: 'different-event', content: undefined }), false);
  assert.deepEqual(state.ended, ['1']);
  await controller.run(target, 'start');
  assert.equal(await controller.run(null, 'stop'), false);
  assert.deepEqual(state.ended, ['1', '2']);
  assert.equal(state.record, null);
});

test('an empty schedule ends tracking and rapid starts do not duplicate the activity', async () => {
  const { state, ports } = fake();
  const controller = new MatchTrackerController(ports);
  await Promise.all([controller.run(target, 'start'), controller.run(target, 'start')]);
  assert.equal(state.started, 1);
  assert.equal(await controller.run({ ...target, content: null }), false);
  assert.deepEqual(state.ended, ['1']);
});

test('activity immediately ends if the app cannot save its identity for later recovery', async () => {
  const { state, ports } = fake();
  const controller = new MatchTrackerController({ ...ports, write: async () => { throw new Error('Storage failed'); } });
  await assert.rejects(controller.run(target, 'start'), /Storage failed/);
  assert.deepEqual(state.ended, ['1']);
});
