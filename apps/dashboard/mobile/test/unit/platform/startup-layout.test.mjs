import assert from 'node:assert/strict';
import { test } from 'node:test';
import config from '../../../app.json' with { type: 'json' };
import { launchLogoOffset, splashWordmark } from '../../../src/lib/navigation/startup-layout.ts';

test('startup wordmark uses the Expo launch width and restores the full-window center', () => {
  const splash = config.expo.plugins.find(p => Array.isArray(p) && p[0] === 'expo-splash-screen')[1];
  assert.equal(splashWordmark.width, splash.imageWidth);
  for (const insets of [{ top: 59, bottom: 34, left: 0, right: 0 }, { top: 20, bottom: 0, left: 24, right: 0 }]) {
    const { x, y } = launchLogoOffset(insets);
    assert.equal((393 - insets.left - insets.right) / 2 + insets.left + x, 393 / 2);
    assert.equal((852 - insets.top - insets.bottom) / 2 + insets.top + y, 852 / 2);
  }
});

test('native cover is held across the first layout frame and cancels on unmount', async () => {
  const { afterLaunchPaint } = await import('../../../src/lib/navigation/startup-layout.ts');
  const frames = new Map();
  let seq = 0;
  const frame = callback => { frames.set(++seq, callback); return seq; };
  const clear = id => frames.delete(id);
  const flush = () => { const batch = [...frames.values()]; frames.clear(); batch.forEach(callback => callback()); };
  let reveals = 0;
  const cancel = afterLaunchPaint(() => reveals++, frame, clear);
  flush();
  assert.equal(reveals, 0);
  cancel();
  flush();
  assert.equal(reveals, 0);
  afterLaunchPaint(() => reveals++, frame, clear);
  flush();
  flush();
  assert.equal(reveals, 1);
});
