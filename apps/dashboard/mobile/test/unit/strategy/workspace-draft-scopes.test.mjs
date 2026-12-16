import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WorkspaceJournal } from '../../../src/features/workspace/workspace-journal.ts';
import { isNoteDraft, isTemplateDraft, noteDraftKey, templateDraftKey } from '../../../src/features/workspace/workspace-draft-scopes.ts';

const account = { origin: 'https://staging.example', account: 'lead', team: 8033 };
const templateScope = { ...account, form: 'existing-form' };
const noteScope = { ...account, match: '2026casnf_qm54' };
const template = { id: 'e7b066ef-ab76-4f85-90a6-35abc3135940', name: 'Pit scouting', target: 'team',
  creator: 'Test', questions: [{ id: 'rating' }], version: 1 };
function memory() {
  const rows = new Map();
  return { getItem: async key => rows.get(key) ?? null, setItem: async (key, value) => { rows.set(key, value); },
    removeItem: async key => { rows.delete(key); } };
}

test('a lost template acknowledgement preserves the published template ID and original command key', async () => {
  const storage = memory();
  const templateStore = (id = 'original-key') => new WorkspaceJournal(storage, () => id, templateDraftKey, isTemplateDraft);
  let first;
  await assert.rejects(templateStore().save(templateScope, { revision: 'new', value: template }, () => true, async command => {
    first = command;
    throw new TypeError('Lost response');
  }), /Lost response/);
  assert.equal(await templateStore().read({ ...templateScope, form: 'different-form' }), undefined);
  const result = await templateStore('new-key').save(templateScope, undefined, () => true, async command => {
    assert.deepEqual(command, first);
    return command.value.id;
  });
  assert.equal(result.result, template.id);
  assert.equal(await templateStore().read(templateScope), undefined);
});

test('a note retry uses the original revision; an intervening different edit blocks replay', async () => {
  const storage = memory();
  const notes = new WorkspaceJournal(storage, () => 'key', noteDraftKey, isNoteDraft);
  const draft = { revision: 'revision-one', value: { team: 8033, body: 'Prefer left start' } };
  let server = { revision: 'revision-one', body: 'Original' };
  let writes = 0;
  const send = async command => {
    if (server.body === command.value.body) return server;
    if (command.revision !== server.revision) throw Object.assign(new Error('Notes changed'), { status: 412 });
    writes++;
    server = { revision: 'revision-two', body: command.value.body };
    throw new TypeError('Lost response');
  };
  await assert.rejects(notes.save(noteScope, draft, () => true, send), /Lost response/);
  server = { revision: 'revision-three', body: 'Another device’s plan' };
  await assert.rejects(notes.save(noteScope, undefined, () => true, send), /Notes changed/);
  assert.equal(writes, 1);
  assert.equal(server.body, 'Another device’s plan');
  assert.equal((await notes.read(noteScope)).status, 'conflict');
  assert.deepEqual((await notes.read(noteScope)).value, draft.value);
});

test('retry after the note was already accepted is a no-op, matching the server’s same-body fast path', async () => {
  const notes = new WorkspaceJournal(memory(), () => 'key', noteDraftKey, isNoteDraft);
  const draft = { revision: 'r1', value: { team: 8033, body: '' } };
  let body = 'Clear me';
  let writes = 0;
  const send = async command => {
    if (body === command.value.body) return 'r2';
    writes++;
    body = command.value.body;
    throw new TypeError('Lost response');
  };
  await assert.rejects(notes.save(noteScope, draft, () => true, send));
  assert.equal((await notes.save(noteScope, undefined, () => true, send)).result, 'r2');
  assert.equal(writes, 1);
  assert.equal(await notes.read(noteScope), undefined);
});

test('non-creation template drafts and malformed notes are rejected before dispatch', async () => {
  const notes = new WorkspaceJournal(memory(), () => 'key', noteDraftKey, isNoteDraft);
  const templates = new WorkspaceJournal(memory(), () => 'key', templateDraftKey, isTemplateDraft);
  const forbidden = () => assert.fail('sent an invalid draft');
  await assert.rejects(templates.save(templateScope, { revision: 'existing', value: template }, () => true, forbidden), /Reload/);
  await assert.rejects(notes.save(noteScope, { revision: 'r1', value: { team: 0, body: 'x' } }, () => true, forbidden), /Reload/);
  await assert.rejects(notes.save(noteScope, { revision: 'r1', value: { team: 8033, body: 'x'.repeat(10001) } }, () => true, forbidden), /Reload/);
});
