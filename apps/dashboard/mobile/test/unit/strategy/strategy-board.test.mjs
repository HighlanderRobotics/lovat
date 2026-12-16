import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyBoard, boardPoint, eraseBoardAt, readBoard } from '../../../src/features/strategy/strategy-board.ts';

const stroke = { id: 'first', points: [[0.2, 0.2], [0.8, 0.8]], width: 3, color: '#dddddd' };
const plan = {
  id: 'match:2026casnf_qm1', eventId: '2026casnf', matchKey: '2026casnf_qm1', participants: [8033, 254, 5940],
  label: 'Qualification 1', private: false, notes: { 8033: 'Ready' }, boards: { auto: [], teleop: [stroke], endgame: [] },
  markers: { teleop: [{ team: 8033, x: 0.1, y: 0.6 }] }, updatedAt: '2026-12-12T00:00:00.000Z',
};

test('the active phase reads legacy Teleop boards and defaults the other markers by alliance', () => {
  const board = readBoard(plan, 'active', [8033, 254], [5940]);
  assert.deepEqual(board.strokes, [stroke]);
  assert.deepEqual(board.markers, [
    { team: 8033, x: 0.1, y: 0.6 },
    { team: 254, x: 0.5, y: 0.8 },
    { team: 5940, x: 0.25, y: 0.2 },
  ]);
  assert.deepEqual(readBoard(undefined, 'auto', [], []), { strokes: [], markers: [] });
});

test('saving a phase preserves all other phase content and rejects non-participant markers', () => {
  const date = '2026-12-12T02:30:00.000Z';
  const board = { strokes: [], markers: [{ team: 254, x: 0.2, y: 0.7 }, { team: 1, x: 0.2, y: 0.7 }] };
  const next = applyBoard(plan, 'active', board, date);
  assert.equal(next.notes, plan.notes);
  assert.equal(next.boards.teleop, plan.boards.teleop);
  assert.equal(next.markers.teleop, plan.markers.teleop);
  assert.deepEqual(next.markers.active, [board.markers[0]]);
  assert.equal(next.updatedAt, date);
});

test('portrait coordinates clamp to the field and erasing beside a segment preserves it', () => {
  assert.deepEqual(boardPoint(-5, 1000, 367.628, 748), [0, 1]);
  assert.deepEqual(boardPoint(50, 100, 100, 200), [0.5, 0.5]);
  assert.deepEqual(eraseBoardAt([stroke], [0.5, 0.52]), []);
  assert.deepEqual(eraseBoardAt([stroke], [0.5, 0.65]), [stroke]);
});
