import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readQualificationForecast } from '../../../src/features/strategy/qualification-forecast.ts';

const event = '2026example';
test('unwraps the server forecast and preserves its tiebreak order', () => {
  const rows = readQualificationForecast({ tournamentKey: event, rankings: [
    { teamNumber: 9902, rankingPoints: 12, matchesPlayed: 3, wins: 0, losses: 2, ties: 1 },
    { teamNumber: 9901, rankingPoints: 12, matchesPlayed: 3, wins: 3, losses: 0, ties: 0 },
    { teamNumber: 9902 }, { teamNumber: -2 },
  ] }, event);
  assert.deepEqual(rows.map(({ teamNumber, rank }) => [teamNumber, rank]), [[9902, 1], [9901, 2]]);
  assert.equal(rows[0].wins, 0);
});
test('supports legacy arrays without inventing a zero-valued record', () => {
  const [row] = readQualificationForecast([{ teamNumber: 8033 }], event);
  assert.deepEqual([row.rankingPoints, row.matchesPlayed, row.wins, row.losses, row.ties], [null, null, null, null, null]);
});
test('keeps unavailable data distinct from a malformed or cross-event response', () => {
  assert.deepEqual(readQualificationForecast('not enough data', event), []);
  assert.deepEqual(readQualificationForecast({ error: 'not enough data' }, event), []);
  for (const value of [null, { tournamentKey: '2026wrong', rankings: [] }, { tournamentKey: event, rankings: {} }]) {
    assert.throws(() => readQualificationForecast(value, event), /forecast is unavailable/);
  }
});
