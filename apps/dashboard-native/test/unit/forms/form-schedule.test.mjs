import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assignmentCoverage, formSchedule, matchingShift, validateFormShifts } from '../../../src/features/forms/form-schedule.ts';

const match = {
  key: '2026casnf_qm1', number: 1, label: 'Qualification 1', qualification: true,
  red: [101, 102, 103].map(number => ({ number })),
  blue: [201, 202, 203].map(number => ({ number })),
};
const shift = { id: 'shift', level: 'qualification', start: 1, end: 4, slots: {} };
const scouts = [{ uuid: 'scouter-id', name: 'Avery' }];

test('team-match coverage reconciles assigned IDs with response names and excludes voided or wrong-slot answers', () => {
  const rows = formSchedule({
    target: 'match',
    shifts: [{ ...shift, slots: { R1: ['scouter-id'], B1: ['Morgan'] } }],
    responses: [
      { match: match.key, team: 101, scouter: 'Avery' },
      { match: match.label, team: 201, scouter: 'Morgan', voided: true },
      { match: match.key, team: 202, scouter: 'Morgan' },
    ],
  }, [match], scouts);
  assert.deepEqual(assignmentCoverage(rows), [
    { label: 'matches', total: 1, assigned: 1, submitted: 1 },
    { label: 'teams', total: 6, assigned: 2, submitted: 1 },
    { label: 'coverage', total: 6, assigned: 2, submitted: 1 },
  ]);
});

test('alliance responses record one completed station for all three teams', () => {
  const rows = formSchedule({
    target: 'alliance',
    shifts: [{ ...shift, slots: { red: ['Avery'] } }],
    responses: [{ match: match.key, alliance: 'red', scouter: 'Avery' }],
  }, [match], scouts);
  assert.equal(rows[0].stations.length, 2);
  assert.deepEqual(assignmentCoverage(rows)[1], { label: 'teams', total: 6, assigned: 3, submitted: 3 });
});

test('adjacent ranges across competition levels are independent and a practice match is excluded', () => {
  const elimination = { ...shift, id: 'elimination', level: 'elimination' };
  assert.equal(validateFormShifts([shift, elimination], 'match'), undefined);
  assert.equal(matchingShift([shift, elimination], { ...match, key: '2026casnf_pm1', qualification: false }), undefined);
  assert.match(validateFormShifts([shift, { ...shift, id: 'collision', start: 4 }], 'match'), /overlap/);
  assert.match(validateFormShifts([{ ...shift, slots: { red: ['Avery'], blue: ['Avery'] } }], 'alliance'), /two stations/);
});
