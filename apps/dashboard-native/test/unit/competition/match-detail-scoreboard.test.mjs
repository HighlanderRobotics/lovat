import assert from 'node:assert/strict';
import test from 'node:test';
import { knownOfficialScore, officialScoreboard, rankOutcome } from '../../../src/features/competition/match-detail-scoreboard.ts';

const match = { key: '2026example_qm1', number: 1, qualification: true, phase: 'Completed' };
const scores = (red, blue, redFlags, blueFlags) => ({
  red: { score: red, rankingBonuses: redFlags }, blue: { score: blue, rankingBonuses: blueFlags },
});

test('final scoreboard distinguishes official zero, unknown bonuses, ties and winners', () => {
  const board = officialScoreboard({ ...match, scores: scores(12, 0, [true, false, true], [false]) });
  assert.equal(board.winner, 'red');
  assert.equal(board.blue.score, 0);
  assert.deepEqual(board.red.bonuses, [true, false, true]);
  assert.equal(board.blue.bonuses, null);
  assert.equal(officialScoreboard({ ...match, scores: scores(88, 88) }).winner, null);
  assert.equal(officialScoreboard({ ...match, scores: scores(88, -1) }).winner, null);
  assert.equal(knownOfficialScore(NaN), null);
});

test('public qualification fallback is only used after that match finishes, and does not override changed scores', () => {
  const published = { ...match, key: '2026casnf_qm1' };
  const board = officialScoreboard(published);
  assert.equal(board.blue.score, 457);
  assert.deepEqual(board.blue.bonuses, [true, true, false]);
  const corrected = officialScoreboard({ ...published, scores: scores(22, null) });
  assert.equal(corrected.red.score, 22);
  assert.equal(corrected.blue.score, null);
  assert.equal(corrected.red.bonuses, null);
  const upcoming = officialScoreboard({ ...published, phase: 'Upcoming' });
  assert.equal(upcoming.blue.score, null);
  assert.equal(upcoming.showBonuses, false);
});

test('eliminations, other years and live matches do not show 2026 qualification bonuses or live winners', () => {
  for (const update of [{ qualification: false }, { key: '2027example_qm1' }, { phase: 'In progress' }]) {
    const board = officialScoreboard({ ...match, scores: scores(12, 0, [true, false, true]), ...update });
    assert.equal(board.showBonuses, false);
    assert.equal(board.red.bonuses, null);
    if (update.phase) assert.equal(board.winner, null);
  }
});

test('rank outcomes are relative to the selected alliance', () => {
  assert.equal(rankOutcome('red', 'win'), 'red');
  assert.equal(rankOutcome('blue', 'win'), 'blue');
  assert.equal(rankOutcome('red', 'loss'), 'blue');
  assert.equal(rankOutcome('blue', 'loss'), 'red');
  assert.equal(rankOutcome('blue', 'tie'), 'tie');
});
