import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assembledReport, parseChunk } from '../../../src/features/scouting/report-qr.ts';

const rawLink = chunk => 'https://lovat.app/c?d=' + JSON.stringify(chunk);
const encodedLink = chunk => 'https://lovat.app/c?' + new URLSearchParams({ d: JSON.stringify(chunk) });
const body = { uuid: 'fixture-do-not-upload', tournamentKey: '2026preview', scouterUuid: 'fixture-only',
  teamNumber: 9901, matchNumber: 19, matchType: 'QUALIFICATION', notes: 'ZIP & #tag + 20% 🦾 "quoted"\nNewline',
  events: [[10, 2, 3, 17], [40, 1, 2]] };
function collectionChunks(report, size) {
  const data = JSON.stringify(report);
  const chunks = [];
  // Wire format produced by Collection's splitScoutReportIntoCodes.
  for (let offset = 0; offset < data.length; offset += size) {
    chunks.push({ uuid: report.uuid, index: offset, total: Math.ceil(data.length / size), data: data.slice(offset, offset + size) });
  }
  return chunks;
}

test('actual Collection offsets assemble out of order without losing punctuation or UTF-16 pairs', () => {
  const size = JSON.stringify(body).indexOf('🦾') + 1;
  const frames = collectionChunks(body, size);
  assert.equal(frames.length, 2);
  assert.equal(frames[1].index, size);
  assert.deepEqual(assembledReport(frames.toReversed().map(frame => parseChunk(rawLink(frame)))), body);
  assert.deepEqual(assembledReport(frames.toReversed().map(frame => parseChunk(encodedLink(frame)))), body);
  assert.deepEqual(assembledReport(collectionChunks(body, 4096)), body);
});

test('legacy ordinal frames still work but holes, duplicates, offsets, size changes, or mixed IDs do not', () => {
  const frames = collectionChunks(body, 100);
  assert.deepEqual(assembledReport(frames.map((frame, index) => ({ ...frame, index }))), body);
  assert.equal(assembledReport(frames.slice(1)), null);
  assert.equal(assembledReport([frames[0], frames[0], ...frames.slice(2)]), null);
  assert.equal(assembledReport([frames[0], { ...frames[1], index: frames[1].index + 2 }, ...frames.slice(2)]), null);
  assert.equal(assembledReport([frames[0], { ...frames[1], uuid: 'other' }, ...frames.slice(2)]), null);
  assert.equal(assembledReport([frames[0], { ...frames[1], total: frames[1].total + 1 }, ...frames.slice(2)]), null);
  assert.equal(assembledReport([{ ...frames[0], data: frames[0].data.slice(1) }, ...frames.slice(1)]), null);
});

test('untrusted URL origins and malformed envelopes are not accepted or opened', () => {
  const [frame] = collectionChunks(body, 100);
  for (const value of ['https://lovat.app/c', rawLink(frame).replace('lovat.app', 'lovat.app.example.invalid'),
    rawLink(frame).replace('lovat.app', 'login@lovat.app'), rawLink(frame).replace('https:', 'http:'),
    rawLink(frame).replace('/c?', '/other?'), rawLink({ ...frame, index: -1 }), rawLink({ ...frame, data: 5 }),
    rawLink({ ...frame, index: 1_000_000_000 }), rawLink({ ...frame, total: 9999 }),
    encodedLink(frame) + '&d=duplicate']) {
    assert.throws(() => parseChunk(value), /not from Lovat/);
  }
});

test('submission requires matching report identity and a known match type', () => {
  for (const patched of [{ teamNumber: '9901' }, { scouterUuid: '' }, { matchType: 'unknown' }, { tournamentKey: '' }]) {
    assert.throws(() => assembledReport(collectionChunks({ ...body, ...patched }, 4096)), /unreadable/);
  }
  assert.throws(() => assembledReport(collectionChunks(body, 4096).map(chunk => ({ ...chunk, uuid: 'different' }))), /unreadable/);
});
