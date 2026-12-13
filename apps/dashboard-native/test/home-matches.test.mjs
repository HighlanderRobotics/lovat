import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayMatchScores, finishedTeamSchedule, homeMatchCards, predictionQuery, readPredictedScores } from '../src/features/home-matches.ts';

const make = (key, phase, red = []) => ({ key, phase, red: red.map(number => ({ number })), blue: [] });

test('Home uses event-wide status, skips practice, and does not claim an unfinished match is live', () => {
  const schedule = [make('event_qm1', 'Completed'), make('event_pm2', 'Upcoming'),
    make('event_qm2', 'Upcoming'), make('event_qm3', 'Upcoming', [8033])];
  assert.deepEqual(homeMatchCards(schedule, 8033).map(({ match, label }) => [match.key, label]), [
    ['event_qm1', 'Last match'], ['event_qm2', 'Next scheduled match'], ['event_qm3', 'Next for 8033'],
  ]);
});

test('Home includes a separately confirmed live match and deduplicates the next team match', () => {
  const schedule = [make('event_qm1', 'Completed'), make('event_qm2', 'In progress'), make('event_qm3', 'Upcoming', [8033])];
  assert.deepEqual(homeMatchCards(schedule, 8033).map(({ label }) => label), ['Last match', 'Live', 'Next match']);
});

test('estimates require all six distinct valid teams and complete finite scores', () => {
  assert.equal(predictionQuery([1, 2, 3, 4, 5, 6], false), 'red1=1&red2=2&red3=3&blue1=4&blue2=5&blue3=6');
  assert.equal(predictionQuery([1, 2, 3], false), null);
  assert.equal(predictionQuery([1, 2, 3, 1, 5, 6], false), null);
  assert.deepEqual(readPredictedScores({ redAlliance: { totalPoints: 0 }, blueAlliance: { totalPoints: 112.7 } }), { red: 0, blue: 113 });
  assert.equal(readPredictedScores({ redAlliance: { totalPoints: null }, blueAlliance: { totalPoints: 0 } }), undefined);
});

test('official scores are never mixed with estimates, even when only one alliance posted', () => {
  const estimate = { red: 20, blue: 21 };
  assert.deepEqual(displayMatchScores({ phase: 'Upcoming' }, estimate), { ...estimate, predicted: true });
  assert.deepEqual(displayMatchScores({ phase: 'Completed' }, estimate), { red: null, blue: null, predicted: false });
  assert.deepEqual(displayMatchScores({ phase: 'In progress', scores: { blue: { score: null }, red: { score: 0 } } }, estimate),
    { red: 0, blue: null, predicted: false });
});

test('Home marks a team done only after all of its known official matches are complete', () => {
  const completed = make('event_qm1', 'Completed', [8033]);
  const opponent = make('event_qm2', 'Upcoming', [1678]);
  const practice = make('event_pm1', 'Upcoming', [8033]);
  assert.equal(finishedTeamSchedule([completed, opponent, practice], 8033), true);
  assert.equal(finishedTeamSchedule([completed, make('event_em1', 'Upcoming', [8033])], 8033), false);
  assert.equal(finishedTeamSchedule([completed, make('event_qm2', 'In progress', [8033])], 8033), false);
  assert.equal(finishedTeamSchedule([opponent], 8033), false);
  assert.equal(finishedTeamSchedule([completed], undefined), false);
});
