import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moveTeam, picklistCsv, rankedTeams, snapshotPicklist } from '../src/features/picklist-model.ts';

test('weighted order breaks ties by team and leaves unscored teams last', () => {
  assert.deepEqual(rankedTeams([
    { team: 72, result: null }, { team: 8, result: -2 }, { team: 17, result: -2 }, { team: 9, result: 3 },
  ]).map(row => row.team), [9, 8, 17, 72]);
});

test('manual moves preserve all teams and updating metrics leaves manual order intact', () => {
  const order = moveTeam([8, 9, 17], 8, 2);
  assert.deepEqual(order, [9, 17, 8]);
  assert.equal(moveTeam(order, 0, 2), order);
  const scores = [{ team: 8, result: 20 }, { team: 9, result: 3 }];
  const snapshot = snapshotPicklist({ name: 'First Pick' }, scores, order);
  assert.deepEqual(snapshot.manualOrder, order);
  assert.deepEqual(snapshot.snapshot.map(row => row.team), [9, 8]);
  assert.deepEqual(snapshotPicklist(snapshot, scores).snapshot.map(row => row.team), [8, 9]);
});

test('export includes the actual order and aligns contributions with their metric columns', () => {
  const csv = picklistCsv([8, 27], [
    { team: 8, result: 3, breakdown: [{ type: 'autoPoints', result: 1 }, { type: 'totalPoints', result: 2 }] },
    { team: 27, result: 9, breakdown: [{ type: 'totalPoints', result: 9 }] },
  ], team => team === 8 ? 'Team, Eight' : '=Formula');
  assert.equal(csv, 'Rank,Team,Name,Score,autoPoints,totalPoints\r\n1,8,"Team, Eight",3,1,2\r\n2,27,\'=Formula,9,,9');
});
