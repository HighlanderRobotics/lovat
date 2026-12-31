import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayMatchScores, finishedTeamSchedule, homeMatchCards } from '../../../src/features/home/home-matches.ts';

const make = (key, phase, red = []) => ({ key, phase, red: red.map(number => ({ number })), blue: [] });

test('Home uses event-wide status, skips practice, and does not claim an unfinished match is live', () => {
  const schedule = [make('event_qm1', 'Completed'), make('event_pm2', 'Upcoming'),
    make('event_qm2', 'Upcoming'), make('event_qm3', 'Upcoming', [8033])];
  assert.deepEqual(homeMatchCards(schedule, 8033).map(({ match, label }) => [match.key, label]), [
    ['event_qm1', 'Last match'], ['event_qm2', 'Next scheduled match'],
  ]);
});

test('Home prioritizes the confirmed live match and next match over the completed match', () => {
  const schedule = [make('event_qm1', 'Completed'), make('event_qm2', 'In progress'), make('event_qm3', 'Upcoming', [8033])];
  assert.deepEqual(homeMatchCards(schedule, 8033).map(({ label }) => label), ['Live', 'Next match']);
});

test('Home shows two distinct upcoming matches before tournament play begins', () => {
  const schedule = [make('event_pm1', 'Upcoming'), make('event_qm1', 'Upcoming'),
    make('event_qm2', 'Upcoming', [8033]), make('event_qm3', 'Upcoming')];
  assert.deepEqual(homeMatchCards(schedule, 8033).map(({ match, label }) => [match.key, label]), [
    ['event_qm1', 'Next scheduled match'], ['event_qm2', 'Next for 8033'],
  ]);
  assert.deepEqual(homeMatchCards(schedule, undefined).map(({ match }) => match.key), ['event_qm1', 'event_qm2']);
});

test('Home shows last and previous when all official matches are complete', () => {
  const schedule = ['1', '2', '3'].map(number => make('event_qm' + number, 'Completed'));
  assert.deepEqual(homeMatchCards(schedule, 8033).map(({ match, label }) => [match.key, label]), [
    ['event_qm3', 'Last match'], ['event_qm2', 'Previous match'],
  ]);
});

test('Home fills the second slot with last or another live match when no future match is available', () => {
  const live = make('event_qm2', 'In progress');
  const last = make('event_qm1', 'Completed');
  assert.deepEqual(homeMatchCards([last, live], 8033).map(({ label }) => label), ['Live', 'Last match']);
  assert.deepEqual(homeMatchCards([live, make('event_qm3', 'In progress')], 8033).map(({ label }) => label), ['Live', 'Live']);
});

test('Home never fabricates another card when the schedule has fewer than two official matches', () => {
  const upcoming = make('event_qm1', 'Upcoming', [8033]);
  assert.deepEqual(homeMatchCards([upcoming, upcoming, make('event_pm1', 'Upcoming')], 8033).map(({ match }) => match.key), ['event_qm1']);
  assert.deepEqual(homeMatchCards([], 8033), []);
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
