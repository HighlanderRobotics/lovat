import test from "node:test";
import assert from "node:assert/strict";
import { scorePicklist } from "../dist/index.js";
test("weighted ranking shares deterministic percentiles, ties and missing data", () => {
  const roster = [3, 2, 1, 4].map((teamNumber) => ({
    teamNumber,
    teamId: String(teamNumber),
    name: String(teamNumber),
  }));
  const analysis = Object.fromEntries(
    [
      [1, 2],
      [2, 8],
      [3, 8],
    ].map(([n, value]) => [n, { metrics: { points: { value, samples: 1 } } }]),
  );
  const scores = scorePicklist(roster, analysis, [
    { metricId: "points", weight: 1, direction: "descending" },
  ]);
  assert.deepEqual(
    scores.map((r) => [r.teamNumber, r.score]),
    [
      [2, 75],
      [3, 75],
      [1, 0],
      [4, null],
    ],
  );
  assert.equal(scores.at(-1).scoreStatus, "insufficient_data");
});
