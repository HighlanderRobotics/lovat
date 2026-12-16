import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acknowledgeBoardSave, boardStorageKey, migrateWhiteboardDraft, prepareBoardSave, queueBoard,
  readBoardQueue, rejectBoardSave } from '../../../src/features/strategy/whiteboard-save.ts';

const scope = { origin: 'https://staging.example', account: 'lead', team: 8033, event: '2026casnf', match: '2026casnf_qm54', phase: 'auto' };
const base = { id: 'plan-1', eventId: scope.event, matchKey: scope.match, label: 'Q54', private: false,
  participants: [8033, 1234], notes: { 8033: 'Retain this note' }, boards: { endgame: [] }, updatedAt: '' };
const stroke = id => ({ id, points: [[0.2, 0.3]], width: 3, color: '#ffffff' });
const draft = (ids, key = 'old-key', revision = 'r1') => ({
  board: { strokes: ids.map(stroke), markers: [] }, commandId: key, baseRevision: revision, updatedAt: '2026-12-12T00:00:00.000Z',
});

test('restart after drawing a later stroke retains the exact first sent command', () => {
  const sent = prepareBoardSave(queueBoard({}, draft(['first'])), base, 'r1', 'auto');
  const state = queueBoard(sent, draft(['first', 'later'], 'later-key'));
  const restarted = readBoardQueue(JSON.stringify(state), scope);
  const latestServer = { ...base, notes: { 8033: 'Different note' } };
  const retry = prepareBoardSave(restarted, latestServer, 'r2', 'auto');
  assert.deepEqual(retry.command, sent.command);
  assert.equal(retry.command.revision, 'r1');
  assert.deepEqual(retry.latest.board.strokes.map(item => item.id), ['first', 'later']);
  assert.equal(retry.command.plan.notes[8033], 'Retain this note');
});

test('acknowledgement rebases only a never-sent successor and keeps other plan fields', () => {
  const sent = prepareBoardSave(queueBoard({}, draft(['first'])), base, 'r1', 'auto');
  const state = queueBoard(sent, draft(['first', 'later'], 'later-key'));
  assert.deepEqual(acknowledgeBoardSave(state, 'different-key', 'r8'), state);
  const acknowledged = acknowledgeBoardSave(state, 'old-key', 'r2');
  assert.equal(acknowledged.command, undefined);
  assert.equal(acknowledged.latest.baseRevision, 'r2');
  const next = prepareBoardSave(acknowledged, sent.command.plan, 'r2', 'auto');
  assert.equal(next.command.key, 'later-key');
  assert.deepEqual(next.command.plan.boards.auto.map(item => item.id), ['first', 'later']);
  assert.deepEqual(next.command.plan.boards.endgame, []);
  assert.deepEqual(acknowledgeBoardSave(next, 'later-key', 'r3'), {});
});

test('a revision conflict preserves the drawing and blocks automatic rebase', () => {
  const sent = prepareBoardSave(queueBoard({}, draft(['first'])), base, 'r1', 'auto');
  const later = queueBoard(sent, draft(['later'], 'later-key'));
  const conflict = rejectBoardSave(later, 'old-key');
  assert.equal(conflict.conflict, true);
  assert.deepEqual(prepareBoardSave(conflict, base, 'r3', 'auto'), conflict);
  assert.deepEqual(conflict.latest.board.strokes.map(item => item.id), ['later']);
  assert.equal(prepareBoardSave(queueBoard({}, draft(['first'])), base, 'r2', 'auto').conflict, true);
});

test('old local drafts are recoverable only under the verified revision with a fresh command key', () => {
  const raw = JSON.stringify(draft(['first']));
  assert.deepEqual(migrateWhiteboardDraft(raw, 'r2', scope, () => 'new-key'), {});
  assert.deepEqual(migrateWhiteboardDraft(raw, 'new', scope, () => 'new-key'), {});
  const recovered = migrateWhiteboardDraft(raw, 'r1', scope, () => 'new-key');
  assert.equal(recovered.latest.commandId, 'new-key');
  assert.equal(recovered.command, undefined);
});

test('stored whiteboards are scoped by service and team and reject a command for another match', () => {
  const key = boardStorageKey(scope);
  assert.notEqual(key, boardStorageKey({ ...scope, team: 9999 }));
  assert.notEqual(key, boardStorageKey({ ...scope, origin: 'https://prod.example' }));
  const state = prepareBoardSave(queueBoard({}, draft(['first'])), base, 'r1', 'auto');
  assert.throws(() => readBoardQueue(JSON.stringify(state), { ...scope, match: '2026casnf_qm53' }), /could not be read/);
});
