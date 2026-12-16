import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mountedScenes, rememberRootTab, routeKey } from '../../../src/lib/navigation/route-scenes.ts';

const root = tab => ({ name: 'root', tab });
const home = root('Home');
const forms = root('Forms');
const settings = { name: 'settings' };

test('mount only the active Home at startup and retain a tab after a first visit', () => {
  const initial = ['Home'];
  assert.deepEqual([...mountedScenes(initial, [home]).values()], [home]);
  const visited = rememberRootTab(initial, forms);
  assert.deepEqual(visited, ['Home', 'Forms']);
  assert.strictEqual(rememberRootTab(visited, forms), visited);
  assert.deepEqual([...mountedScenes(visited, [home]).values()], [home, forms]);
});

test('deep links mount the full active stack, and popped routes remain only while departing', () => {
  assert.deepEqual([...mountedScenes(['Home'], [forms, settings]).values()], [home, forms, settings]);
  const leaving = mountedScenes(['Home', 'Forms'], [forms], settings);
  assert.equal(leaving.get(routeKey(settings)), settings);
  assert.deepEqual([...leaving.values()], [home, forms, settings]);
  assert.equal(mountedScenes(['Home', 'Forms'], [forms]).has(routeKey(settings)), false);
});
