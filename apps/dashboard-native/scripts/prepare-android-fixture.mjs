import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

assert.equal(process.env.LOVAT_DISPOSABLE_BUILD, '1', 'use a disposable checkout');
assert.ok(!existsSync('.git') && !existsSync('../../.git') && !existsSync('android'),
  'generate the fixture only in a fresh source archive, not a git checkout');
const config = JSON.parse(readFileSync('app.json', 'utf8'));
assert.equal(config.expo.android.package, 'com.frc8033.lovatdashboard');
assert.equal(config.expo.scheme, 'com.frc8033.lovatdashboard');
assert.match(readFileSync('src/lib/browser/browser-preview.ts', 'utf8'), /const browserMode: BrowserMode = 'native';/);
config.expo.name = 'Lovat Dashboard Fixture';
config.expo.slug = 'lovat-dashboard-native-fixture';
config.expo.scheme = 'com.frc8033.lovatdashboard.fixture';
config.expo.android.package = 'com.frc8033.lovatdashboard.fixture';
config.expo.android.blockedPermissions = [
  ...(config.expo.android.blockedPermissions ?? []), 'android.permission.INTERNET',
];
writeFileSync('app.json', JSON.stringify(config, null, 2) + '\n');
writeFileSync('src/lib/browser/browser-preview.ts', `import { fixtureRequest, previewEvent, previewProfile } from './preview-fixtures';
import type { Event, Profile } from '../api';
export type BrowserMode = 'native' | 'preview' | 'authenticated' | 'disabled';
export type BrowserSeed = { profile: Profile; event: Event };
export const browserMode: BrowserMode = 'preview';
export const browserSeed: BrowserSeed = { profile: previewProfile, event: previewEvent };
export const browserRequest = fixtureRequest;
`);
