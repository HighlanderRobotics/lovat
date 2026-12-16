import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureRequest, previewEvent } from '../../../src/lib/browser/preview-fixtures.ts';

test('browser fixtures reject mutations and upstream URLs without using a live service', () => {
  for (const method of ['PUT', 'PoSt', 'PATCH', 'DELETE']) {
    assert.equal(fixtureRequest('/v1/manager/workspace/forms', method).status, 405);
  }
  assert.equal(fixtureRequest('https://api.lovat.app/v1/manager/profile').status, 404);
  assert.equal(fixtureRequest('/v2/app/auth/challenges').status, 404);
});

test('sample rankings, match schedule, and form use only synthetic IDs', () => {
  const schedule = fixtureRequest('/v1/manager/matches/' + previewEvent.key).value;
  assert.ok(schedule.includes(null), "the synthetic schedule includes a missing ordinal");
  assert.ok(schedule.filter(Boolean).every(match => /^99\d{2}$/.test(match.team1.number)));
  assert.equal(fixtureRequest('/v1/manager/profile').value.email, 'preview@example.invalid');
  assert.equal(fixtureRequest('/v1/manager/workspace/forms').value.items[0].value.responses.length, 0);
});
