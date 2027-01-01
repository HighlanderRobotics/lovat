import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readMatchSchedule } from '../../../src/lib/schedule-wire.ts';
import { readDashboardPreferences, readTournamentRankings, readTournamentTeams } from '../../../src/features/home/home-data.ts';

test('Home recovers from broken or partial persisted preferences instead of reading an invalid favorites list', () => {
  for (const raw of ['{', '{}', 'null', '"old"', '[]', null]) {
    assert.deepEqual(readDashboardPreferences(raw), { event: null, favorites: [] });
  }
  const event = { key: '2026casnf', name: 'San Francisco', location: 'SF', date: '2026-03-14' };
  assert.deepEqual(readDashboardPreferences(JSON.stringify({ event, favorites: [8033, 8033, '1678', -1, 1678] })),
    { event, favorites: [8033, 1678] });
  assert.deepEqual(readDashboardPreferences(JSON.stringify({ event: { key: '../other', name: 'Malformed' }, favorites: null })),
    { event: null, favorites: [] });
});

test('unusable tournament payloads become retryable errors and don’t enter the render tree', () => {
  assert.throws(() => readTournamentTeams({ teams: [] }), /Could not load teams/);
  assert.throws(() => readTournamentRankings('<html>'), /Could not load rankings/);
  assert.deepEqual(readTournamentTeams([null, { number: 8033, name: {} }]),
    [{ number: 8033, name: '', avatar: undefined }]);
  assert.deepEqual(readTournamentRankings([{ number: 8033, name: 'Highlanders', rank: '1', rankingPoints: 0, matchesPlayed: 0 }]),
    [{ number: 8033, name: 'Highlanders', avatar: undefined, rank: null, rankingPoints: 0, matchesPlayed: 0 }]);
});

const slot = number => ({ number, scouters: [{ name: 'Fixture scout', scouted: true }], externalReports: 0 });
const match = matchNumber => ({
  matchNumber, matchType: 0, finished: true, scouted: true,
  team1: slot(8033), team2: slot(2), team3: slot(3), team4: slot(4), team5: slot(5), team6: slot(6),
  scores: { red: { score: 0 }, blue: { score: 45, rankingBonuses: [false, true] } },
});

test('a sparse server schedule and alliance-free practice row don’t break Home', () => {
  const data = [null, match(2), null, match(4), { matchNumber: 1, matchType: 2, scouted: true, finished: false, teams: [slot(8033)] }];
  const parsed = readMatchSchedule(data, '2026casnf');
  assert.deepEqual(parsed.map(row => row.key), ['2026casnf_qm2', '2026casnf_qm4']);
  assert.equal(parsed[0].scores.red.score, 0);
  assert.deepEqual(parsed[0].scores.blue.rankingBonuses, [false, true]);
  assert.deepEqual(parsed[0].red[0], slot(8033));
  const partial = readMatchSchedule([{ ...match(3), scores: { red: { score: 17 } } }], '2026casnf');
  assert.equal(partial[0].scores.red.score, 17);
  assert.deepEqual(partial[0].scores.blue, { score: null });
});
test('malformed official alliances become a load error before rendering', () => {
  assert.throws(() => readMatchSchedule([{ ...match(4), team3: undefined }], '2026casnf'), /Could not load the match schedule/);
  assert.throws(() => readMatchSchedule('not a schedule', '2026casnf'), /Could not load the match schedule/);
});

test('event alias roster identity retains numeric report routing and displayed robot label', () => {
  const row = { number: 9971, name: '8033B', displayNumber: '8033B', robotBuildId: 'event-b', parentTeamNumber: 8033 };
  assert.deepEqual(readTournamentTeams([row]), [{ ...row, avatar: undefined }]);
  assert.deepEqual(readTournamentTeams([{ number: 9971, name: 'Actual 9971' }]), [{ number: 9971, name: 'Actual 9971', avatar: undefined }]);
});
