import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

test('third-party notice inventory still matches the lockfile and reviewed license texts', () => {
  const result = spawnSync(process.execPath, ['scripts/third-party-notices.mjs', '--check'], {
    cwd: new URL('../../../', import.meta.url), encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr || String(result.error));
});
