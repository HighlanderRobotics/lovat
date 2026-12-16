import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FormSaveJournal, formSaveKey } from '../../../src/features/forms/form-save-journal.ts';

const scope = { origin: 'https://staging.example', account: 'scouting-lead', team: 8033, form: 'form-1' };
const edit = {
  revision: 'origin-revision', value: {
    id: 'form-1', name: 'Pit scouting', description: '', questions: [],
    responses: [], assignments: {}, shifts: [],
  },
};
const allowed = () => true;
const model = () => {
  const rows = new Map();
  return {
    getItem: async key => rows.get(key) ?? null,
    setItem: async (key, value) => { rows.set(key, value); },
    removeItem: async key => { rows.delete(key); },
  };
};

test('a response lost after server acceptance replays one command across app restart', async () => {
  const storage = model();
  const journal = new FormSaveJournal(storage, () => 'original-key');
  const receipts = new Map();
  let writes = 0;
  async function send(command) {
    assert.equal(command.revision, edit.revision);
    assert.deepEqual(command.value, edit.value);
    if (receipts.has(command.key)) return receipts.get(command.key);
    writes++;
    receipts.set(command.key, { revision: 'new-revision', value: command.value });
    throw new TypeError('Network request failed');
  }
  await assert.rejects(journal.save(scope, edit, allowed, send), /Network request failed/);
  assert.equal((await journal.read(scope))?.key, 'original-key');
  const restarted = new FormSaveJournal(storage, () => 'new-key');
  assert.equal((await restarted.save(scope, undefined, allowed, send)).result.revision, 'new-revision');
  assert.equal(writes, 1);
  assert.equal(await restarted.read(scope), undefined);
});

test('a revision conflict keeps the original draft for review and cannot be replayed', async () => {
  const journal = new FormSaveJournal(model(), () => 'key');
  const conflict = Object.assign(new Error('Form changed'), { status: 412 });
  await assert.rejects(journal.save(scope, edit, allowed, async () => { throw conflict; }), /Form changed/);
  assert.equal((await journal.read(scope))?.status, 'conflict');
  await assert.rejects(journal.save(scope, undefined, allowed, () => assert.fail('sent despite conflict')), /cannot be retried/);
  assert.deepEqual((await journal.read(scope))?.value, edit.value);
  await journal.discard(scope);
  assert.equal(await journal.read(scope), undefined);
});

test('a rejected request and a later payload cannot reuse the saved command', async () => {
  const journal = new FormSaveJournal(model(), () => 'key');
  const rejected = Object.assign(new Error('Not permitted'), { status: 403 });
  await assert.rejects(journal.save(scope, edit, allowed, async () => { throw rejected; }), /Not permitted/);
  assert.equal((await journal.read(scope))?.status, 'blocked');
  await assert.rejects(journal.save(scope, { ...edit, value: { ...edit.value, name: 'New name' } },
    allowed, () => assert.fail('overwrote prior command')), /existing saved draft/);
});

test('an account, team, server or form change cannot load a different partition’s command', async () => {
  const journal = new FormSaveJournal(model(), () => 'key');
  await assert.rejects(journal.save(scope, edit, allowed, async () => { throw new Error('No connection'); }));
  for (const changed of [{ account: 'different-user' }, { team: 9999 }, { origin: 'https://prod.example' }, { form: 'other' }]) {
    assert.equal(await journal.read({ ...scope, ...changed }), undefined);
  }
  assert.notEqual(formSaveKey({ ...scope, account: '"a",1' }), formSaveKey(scope));
});

test('lost admin access before dispatch or local storage failure never sends an edit', async () => {
  const storage = model();
  const journal = new FormSaveJournal(storage, () => 'key');
  let checks = 0;
  await assert.rejects(journal.save(scope, edit, () => ++checks === 1, () => assert.fail('sent after role change')), /Admin access/);
  assert.equal((await journal.read(scope))?.status, 'pending');
  const full = new FormSaveJournal({ ...storage, getItem: async () => null,
    setItem: async () => { throw new Error('Storage full'); } }, () => 'key');
  await assert.rejects(full.save(scope, edit, allowed, () => assert.fail('sent without saved command')), /Storage full/);
});

test('two mounted editors cannot send competing mutations', async () => {
  const journal = new FormSaveJournal(model(), () => 'key');
  let finish;
  let didStart;
  const started = new Promise(resolve => { didStart = resolve; });
  const first = journal.save(scope, edit, allowed, () => new Promise(resolve => { finish = resolve; didStart(); }));
  await started;
  await assert.rejects(journal.save(scope, edit, allowed, () => assert.fail('concurrent send')), /already saving/);
  finish('saved');
  assert.equal((await first).result, 'saved');
});

test('retryable throttling retains the command, and acknowledged cleanup failure is not a new write', async () => {
  const storage = model();
  const journal = new FormSaveJournal({ ...storage, removeItem: async () => { throw new Error('Storage unavailable'); } }, () => 'key');
  await assert.rejects(journal.save(scope, edit, allowed, async () => { throw Object.assign(new Error('Slow down'), { status: 429 }); }), /Slow down/);
  assert.equal((await journal.read(scope))?.status, 'pending');
  const saved = await journal.save(scope, undefined, allowed, async command => command.key);
  assert.deepEqual(saved, { result: 'key', cleaned: false });
  assert.equal((await journal.read(scope))?.key, 'key');
});

test('restarting an unsynced creation reuses the original form id, revision and save key', async () => {
  const storage = model();
  const journal = new FormSaveJournal(storage, () => 'original-creation-key');
  const createScope = { ...scope, form: null };
  const draft = { revision: 'new', value: { ...edit.value, id: 'local:f3c12152-51a5-4936-a515-5ba0ad547129' } };
  await assert.rejects(journal.save(createScope, draft, allowed, async () => { throw new Error('No connection'); }));
  await assert.rejects(journal.save(scope, draft, allowed, () => assert.fail('new command in edit scope')), /Reload/);
  await assert.rejects(journal.save(createScope, edit, allowed, () => assert.fail('second command in creation scope')), /existing saved draft/);
  const restarted = new FormSaveJournal(storage, () => 'different-key');
  const saved = await restarted.save(createScope, undefined, allowed, async command => command);
  assert.equal(saved.result.key, 'original-creation-key');
  assert.equal(saved.result.revision, 'new');
  assert.equal(saved.result.value.id, draft.value.id);
});
