import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assembledReport, parseChunk } from '../src/features/report-qr.ts';

const link = chunk => 'https://lovat.app/?' + new URLSearchParams({ d: JSON.stringify(chunk) });
const body = { teamNumber: 8033, matchNumber: 19, matchType: 'QUALIFICATION' };
const data = JSON.stringify(body);
const first = { uuid: 'a', index: 0, total: 2, data: data.slice(0, 17) };
const second = { ...first, index: 1, data: data.slice(17) };

test('Collection report chunks assemble in index order', () => {
  assert.deepEqual(assembledReport([parseChunk(link(second)), parseChunk(link(first))]), body);
  assert.equal(assembledReport([first]), null);
  assert.equal(assembledReport([first, first]), null);
});
test('the scanner rejects non-report URLs and invalid chunk fields', () => {
  assert.throws(() => parseChunk('https://lovat.app/'), /not from Lovat/);
  assert.throws(() => parseChunk(link({ ...first, index: -1 })), /not from Lovat/);
  assert.throws(() => parseChunk(link({ ...first, data: 5 })), /not from Lovat/);
});
