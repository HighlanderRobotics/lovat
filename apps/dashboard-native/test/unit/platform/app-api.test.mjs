import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AppApiError, readAppData, workspacePath } from '../../../src/lib/app-api-contract.ts';

test('workspace totals use the selected event season and otherwise use the workspace default', () => {
  assert.equal(workspacePath('2026casnf'), '/workspace?season=2026');
  assert.equal(workspacePath('2027CAVAL'), '/workspace?season=2027');
  assert.equal(workspacePath('1900casnf'), '/workspace');
  assert.equal(workspacePath(), '/workspace');
});

test('a support write succeeds only with a valid v2 response envelope', async () => {
  const data = { contactId: 'receipt', status: 'accepted' };
  assert.deepEqual(await readAppData(Response.json({ data }, { status: 202 })), data);
  await assert.rejects(readAppData(Response.json({ status: 'accepted' })), error =>
    error instanceof AppApiError && error.code === 'invalid_response');
});

test('expired and unavailable v2 services expose their real error states', async () => {
  const failure = (code, status) => readAppData(Response.json({ code }, { status }));
  await assert.rejects(failure('session_expired', 401), error =>
    error instanceof AppApiError && error.status === 401 && error.code === 'session_expired');
  await assert.rejects(failure('contact_unavailable', 503), error =>
    error instanceof AppApiError && error.message.includes('Your draft is saved.'));
  await assert.rejects(failure('toString', 502), { message: 'Could not complete the Lovat request.' });
});
