import test from "node:test";
import assert from "node:assert/strict";
import {
  splitScoutReportIntoCodes,
  reportCode,
  parseChunk,
  assembledReport,
  ChunkedReport,
} from "../dist/report-transfer.js";
const sample = {
  uuid: "report",
  scouterUuid: "scout",
  teamNumber: 8033,
  matchNumber: 42,
  tournamentKey: "2026casf",
  matchType: "QUALIFICATION",
  notes: "A+B & #3 50%20 🤖\n",
};
test("Collection producer and both Dashboard readers preserve legacy raw URLs", () => {
  const chunks = splitScoutReportIntoCodes(sample, 32).map((chunk) =>
    parseChunk(reportCode(chunk)),
  );
  const reader = new ChunkedReport(chunks.at(-1));
  for (const chunk of chunks.slice(0, -1).reverse()) reader.add(chunk);
  assert.equal(reader.isComplete, true);
  assert.deepEqual(JSON.parse(reader.data), sample);
  assert.deepEqual(assembledReport(chunks), sample);
  assert.equal(reader.add(chunks[0]), false);
});
test("mixed identity, total, duplicates and gaps cannot complete", () => {
  const chunks = splitScoutReportIntoCodes(sample, 32);
  const reader = new ChunkedReport(chunks[0]);
  assert.equal(reader.add({ ...chunks[1], uuid: "other" }), false);
  assert.equal(reader.add({ ...chunks[1], total: 99 }), false);
  assert.equal(reader.add(chunks[0]), false);
  assert.equal(reader.isComplete, false);
  assert.equal(assembledReport(chunks.slice(1)), null);
  assert.throws(() =>
    parseChunk(reportCode(chunks[0]).replace("lovat.app", "evil.test")),
  );
});
