import assert from 'node:assert/strict';
import test from 'node:test';
import { scoutReportDetail, scoutReportShotTotals, scoutReportTimeline } from '../../../src/features/scouting/scout-report-detail.ts';

test('official report endpoints with no visible metrics return a real empty state', () => {
  for (const data of [{}, { totalPoints: null, robotRoles: [100] }, 'denied', []]) assert.equal(scoutReportDetail(data), null);
});

test('scouting report groups server fields, preserves zero and exposes notes', () => {
  const report = scoutReportDetail({ totalPoints: 0, robotRoles: [1, 1, 4, 9], accuracy: null, totalBallsFed: 0,
    defenseEffectiveness: 0, autoClimb: 2, climbResult: 3, note: ' a note ', robotBrokeDescription: ' intake issue ',
    reliability: 'FLAGGED_SYSTEM' });
  assert.equal(report.score, 0);
  assert.equal(report.roles, 'Scoring, Immobile');
  assert.equal(report.excluded, true);
  assert.equal(report.notes, 'a note');
  assert.equal(report.robotIssue, 'intake issue');
  const rows = Object.fromEntries(report.sections.flatMap(section => section.rows.map(row => [row.label, row.value])));
  assert.equal(rows['Accuracy'], null);
  assert.equal(rows['Feed shots'], 0);
  assert.equal(rows['Defense Effectiveness'], 1);
  assert.equal(rows['Auto Climb'], 'Succeeded');
  assert.equal(rows['Endgame Climb'], 'L2');
  assert.equal(scoutReportDetail({ score: 0, defenseEffectiveness: 9 }), null);
});

test('timeline sorts elapsed seconds, keeps capture order inside ties, and does not invent positions', () => {
  const events = scoutReportTimeline([[60.1, 1, 2, 17], [59.99, 0, 8], [59.99, 5, 1], ['60', 1, 2], [-1, 0, 0]]);
  assert.deepEqual(events.map(event => [event.clock, event.action, event.context]), [
    ['0:59', 'Started scoring', ''], ['0:59', 'Started contact defending', 'the left bump'],
    ['1:00', 'Finished scoring', 'the hub · 17 points'],
  ]);
});

test('report overview uses observed shot quantities without inventing missing counts', () => {
  const events = [{ action: 'START_SCORING' }, { action: 'STOP_SCORING', quantity: 14, points: 7 },
    { action: 'STOP_SCORING', quantity: 0 }, { action: 'STOP_FEEDING', quantity: 8 }];
  const counted = scoutReportShotTotals({ events });
  assert.deepEqual(counted, { hubShots: 14, throughput: 22 });
  assert.deepEqual(scoutReportShotTotals({ events: [...events, { action: 'STOP_SCORING', points: 10 }] }),
    { hubShots: null, throughput: null });
  assert.equal(scoutReportShotTotals({ events: [] }), null);
  const overview = scoutReportDetail({ totalPoints: 10, volleys: 9, accuracy: 4,
    campingDefenseTime: 3.5, contactDefenseTime: 2, driverAbility: 5, totalBallsFed: 8 }, counted);
  const values = new Map(overview.sections.flatMap(section => section.rows.map(row => [row.label, [row.value, row.unit]])));
  assert.deepEqual(values.get('Hub Shots'), [14, undefined]);
  assert.deepEqual(values.get('Total Throughput'), [22, undefined]);
  assert.deepEqual(values.get('Accuracy'), ['80–90%', undefined]);
  assert.deepEqual(values.get('Total Time'), [5.5, ' s']);
  assert.deepEqual(values.get('Driver ability'), [5, '/5']);
});

test('timeline descriptions read as one line and preserve the API points distinction', () => {
  assert.deepEqual(scoutReportTimeline([[60, 1, 2, 1], [0, 2, 8]]).map(event => event.description),
    ['Started the match', 'Finished scoring at the hub · 1 point']);
});
