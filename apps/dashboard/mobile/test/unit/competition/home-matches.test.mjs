import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayMatchScores, finishedTeamSchedule, homeMatchCards } from '../../../src/features/home/home-matches.ts';

const make = (key, phase, red = []) => ({ key, phase, red: red.map(number => ({ number })), blue: [] });

const selected = (schedule, team = 8033) =>
  homeMatchCards(schedule, team).map(({ match, label }) => [match.key, label]);

test('Home shows the next scheduled match and the next distinct match for the registered team', () => {
  const schedule = [make('event_qm1', 'Completed'), make('event_pm2', 'Upcoming'),
    make('event_qm2', 'Upcoming'), make('event_qm3', 'Upcoming', [8033])];
  assert.deepEqual(selected(schedule), [
    ['event_qm2', 'Next scheduled match'], ['event_qm3', 'Next for 8033'],
  ]);
  assert.deepEqual(selected(schedule, 1678), [
    ['event_qm2', 'Next scheduled match'], ['event_qm1', 'Previous match'],
  ]);
});

test('Home prioritizes upcoming matches even if play is currently live', () => {
  const schedule = [make('event_qm1', 'Completed'), make('event_qm2', 'In progress'),
    make('event_qm3', 'Upcoming', [8033]), make('event_qm4', 'Upcoming', [8033])];
  assert.deepEqual(selected(schedule), [
    ['event_qm3', 'Next scheduled match'], ['event_qm4', 'Next for 8033'],
  ]);
});

test('Home falls back to previous when the next team match is already shown', () => {
  const schedule = [make('event_qm1', 'Completed'), make('event_qm2', 'Upcoming', [8033]),
    make('event_qm3', 'Upcoming', [1678])];
  assert.deepEqual(selected(schedule), [
    ['event_qm2', 'Next scheduled match'], ['event_qm1', 'Previous match'],
  ]);
});

test('Home shows the first two upcoming matches in chronological order before play begins', () => {
  const schedule = [make('event_pm1', 'Upcoming'), make('event_qm1', 'Upcoming'),
    make('event_qm2', 'Upcoming'), make('event_qm3', 'Upcoming', [8033])];
  assert.deepEqual(selected(schedule), [
    ['event_qm1', 'Next scheduled match'], ['event_qm2', 'Upcoming match'],
  ]);
});

test('Home shows two most recent results oldest to latest when all official matches are complete', () => {
  const schedule = ['1', '2', '3'].map(number => make('event_qm' + number, 'Completed'));
  assert.deepEqual(selected(schedule), [
    ['event_qm2', 'Previous match'], ['event_qm3', 'Last match'],
  ]);
});

test('Home fills the second slot with a previous or another live match if no upcoming match is left', () => {
  const live = make('event_qm2', 'In progress');
  const last = make('event_qm1', 'Completed');
  assert.deepEqual(homeMatchCards([last, live], 8033).map(({ label }) => label), ['Live', 'Previous match']);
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
