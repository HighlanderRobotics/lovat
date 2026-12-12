import assert from 'node:assert/strict';
import test from 'node:test';
import { scoutReportDetail, scoutReportTimeline } from '../src/features/scout-report-detail.ts';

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
  assert.equal(rows['Fuel fed'], 0);
  assert.equal(rows['Defense effectiveness /5'], 1);
  assert.equal(rows['Auto climb'], 'Succeeded');
  assert.equal(rows['Endgame climb'], 'L2');
  assert.equal(scoutReportDetail({ score: 0, defenseEffectiveness: 9 }), null);
});

test('timeline sorts elapsed seconds, keeps capture order inside ties, and does not invent positions', () => {
  const events = scoutReportTimeline([[60.1, 1, 2, 17], [59.99, 0, 8], [59.99, 5, 1], ['60', 1, 2], [-1, 0, 0]]);
  assert.deepEqual(events.map(event => [event.clock, event.action, event.context]), [
    ['0:59', 'Started scoring', ''], ['0:59', 'Started contact defending', 'the left bump'],
    ['1:00', 'Finished scoring', 'the hub · 17 fuel'],
  ]);
});
