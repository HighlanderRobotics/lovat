import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readWeights, hasWeights, moveTeam, moveTeamDraft, picklistCsv, rankedTeams, sameTeamOrder, snapshotPicklist, visiblePicklistRows } from '../../../src/features/picklists/picklist-model.ts';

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

test('stationary and out-of-range moves leave the draft clean; moving back clears it', () => {
  const baseline = [8, 9, 17];
  assert.equal(moveTeamDraft(undefined, baseline, 8, 0), undefined);
  assert.equal(moveTeamDraft(undefined, baseline, 8, -1), undefined);
  assert.equal(moveTeamDraft(undefined, baseline, 17, 3), undefined);
  const draft = moveTeamDraft(undefined, baseline, 8, 2);
  assert.deepEqual(draft, [9, 17, 8]);
  assert.equal(moveTeamDraft(draft, baseline, 8, 2), draft);
  assert.equal(moveTeamDraft(draft, baseline, 8, 0), undefined);
  assert.equal(sameTeamOrder([...baseline], baseline), true);
  assert.equal(sameTeamOrder(draft, baseline), false);
  assert.equal(sameTeamOrder([8, 9], baseline), false);
});

test('filtering a long picklist by name or number preserves original rank', () => {
  const teams = Array.from({ length: 100 }, (_, index) => 1000 + index);
  const teamName = number => number === 1099 ? 'Demo Circuits' : '';
  for (const filter of ['  dEmO ', '099']) {
    assert.deepEqual(visiblePicklistRows(teams, filter, teamName), [{ number: 1099, index: 99 }]);
  }
  assert.equal(visiblePicklistRows(teams, ' ', teamName).length, 100);
});

test("new picklists start at zero and stored weights are preserved", () => {
  assert.equal(hasWeights(readWeights(undefined)), false);
  assert.deepEqual(Object.values(readWeights(undefined)), Array(16).fill(0));
  assert.equal(readWeights({totalPoints: 7}).totalPoints, 7);
});
