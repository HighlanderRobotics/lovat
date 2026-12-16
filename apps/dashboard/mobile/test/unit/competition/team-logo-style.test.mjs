import assert from 'node:assert/strict';
import { test } from 'node:test';
import { teamArtworkSize, teamLogoTile } from '../../../src/components/team-logo-style.ts';

test('Figma team tiles keep their individual backgrounds with a centered 24-point logo', () => {
  assert.deepEqual([114, 5940, 8033, 7426].map(n => teamLogoTile(n, true).backgroundColor),
    ['#0201ff', '#ffe0bb', '#ffffff', '#dcab26']);
  assert.equal(teamArtworkSize(38), 24);
  assert.equal(teamArtworkSize(28), 18);
});

test('valid transparent art has no gray backing; missing art keeps a readable number', () => {
  assert.equal(teamLogoTile(9901, true).backgroundColor, 'transparent');
  assert.deepEqual(teamLogoTile(9901, false), { backgroundColor: '#424242', numberColor: '#e0e0e0' });
  assert.equal(teamLogoTile(8033, false).numberColor, '#1f1f1f');
});
