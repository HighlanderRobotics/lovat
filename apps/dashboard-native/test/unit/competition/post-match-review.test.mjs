import assert from 'node:assert/strict';
import test from 'node:test';
import { allianceStats, notesForMatch } from '../../../src/features/competition/post-match-review.ts';

test('post-match summary keeps real zero bonuses without inventing unavailable values', () => {
  assert.deepEqual(allianceStats({ score: 12, fouls: 0, autoClimb: 20, climb: -1 }), [
    { label: 'Fouls', value: 0 }, { label: 'Auto Climb', value: 20 }, { label: 'Climb', value: null },
  ]);
  assert.deepEqual(allianceStats().map(stat => stat.value), [null, null, null]);
  assert.deepEqual(allianceStats({ fouls: '0', autoClimb: Infinity, climb: NaN }).map(stat => stat.value), [null, null, null]);
});

test('exact event and match identity includes each long-key station and excludes lookalike keys', () => {
  const ids = ['2026abc_qm1', '2026abc_qm1_0', '2026abc_qm1_5', '2026abc_qm1_6', '2026abc_qm1_0_extra', '2026abc_qm10_3',
    '2026abc_em1_0', '2026other_qm1_2', null, {}];
  assert.deepEqual(notesForMatch(ids.map((match, index) => ({ match, notes: String(index) })), '2026abc_qm1').map(note => note.text), ['0', '1', '2']);
});

test('robot issues render independently, but authors never appear outside the viewer team', () => {
  const value = [{ match: '2026abc_qm1_4', notes: '   ', robotBrokeDescription: ' Intake jam ', sourceTeam: 8033, scouterName: ' Same team ' },
    { match: '2026abc_qm1_1', notes: 'Broke free', sourceTeam: 9999, scouterName: 'External name' },
    { match: '2026abc_qm1_2', notes: false, robotBrokeDescription: 1 }, null];
  assert.deepEqual(notesForMatch(value, '2026abc_qm1', 8033), [
    { text: 'Intake jam', kind: 'Robot issue', author: 'Same team' },
    { text: 'Broke free', kind: 'Note', author: undefined },
  ]);
  assert.equal(notesForMatch(value, '2026abc_qm1')[0].author, undefined);
});
