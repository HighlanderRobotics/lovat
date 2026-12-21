import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allianceCoverage, partnerAssignments } from '../../../src/features/scouting/alliance-overlay.ts';

const schedule = [{ key: 'q4', number: 4, qualification: true }, { key: 'q7', number: 7, qualification: true },
  { key: 'e1', number: 1, qualification: false }];

test('partner assignments use actual match ordinals through gaps and playoffs, not array indexes', () => {
  const overlay = partnerAssignments(schedule, [
    { teamNumber: 2, startOrdinal: 4, endOrdinal: 4, slots: { B1: ['Avery'] } },
    { teamNumber: 3, startOrdinal: 7, endOrdinal: 8, slots: { R1: ['Blair'] } },
  ]);
  assert.deepEqual(overlay.get('q4'), { B1: [{ name: 'Avery', teamNumber: 2 }] });
  assert.deepEqual(overlay.get('q7'), overlay.get('e1'));
  assert.equal(overlay.get('e1').R1[0].teamNumber, 3);
  assert.equal(partnerAssignments(schedule, []).size, 0);
});

test('coverage distinguishes separate stations and preserves contributor attribution', () => {
  const result = allianceCoverage(schedule, [{ ordinal: 7, stations: { B1: [2, 3], R1: [2] } },
    { ordinal: 8, stations: { R2: [3] } }, { ordinal: 9, stations: { R2: [3] } }]);
  assert.equal(result.size, 2);
  assert.deepEqual(result.get('q7'), { B1: [2, 3], R1: [2] });
  assert.deepEqual(result.get('e1'), { R2: [3] });
});
