import { test } from "node:test";
import assert from "node:assert/strict";
import { rankSimulationData } from "../dist/domain/rankSimulation.js";
import { parseRankSimulationData } from "@lovat/contracts";
import { registerPredictions } from "../dist/services/predictions.js";
import { ServiceRouter } from "../dist/http/router.js";

const fixture = (number, extra = {}) => ({
  key: "2026test_qm" + number,
  matchNumber: number,
  status: "SCHEDULED",
  winningAlliance: null,
  teamSlots: [1, 2, 3, 4, 5, 6].map((teamNumber, i) => ({
    teamNumber,
    alliance: i < 3 ? "RED" : "BLUE",
  })),
  alliances: [],
  ...extra,
});
const point = (value) => ({
  metrics: { totalPoints: { value, samples: 1, version: 1 } },
});
const data = {
  season: 2026,
  teams: Object.fromEntries(
    [1, 2, 3, 4, 5, 6].map((team) => {
      const value = team <= 3 ? 100 : 50;
      return [
        team,
        { ...point(value), timeline: [point(value - 2), point(value + 2)] },
      ];
    }),
  ),
};
test("rank simulation returns sorted predictions and immutable official results, including surrogate/DQ flags", () => {
  const completed = fixture(1, {
    status: "COMPLETED",
    winningAlliance: "BLUE",
    alliances: [
      { color: "RED", score: 120, scoreBreakdown: { rp: 1 } },
      { color: "BLUE", score: 145, scoreBreakdown: { rp: 5 } },
    ],
    teamSlots: fixture(1).teamSlots.map((s) =>
      s.teamNumber === 1
        ? { ...s, surrogate: true }
        : s.teamNumber === 2
          ? { ...s, disqualified: true }
          : s,
    ),
  });
  const result = parseRankSimulationData(
    rankSimulationData(
      "2026test",
      [fixture(2), completed, fixture(3, { status: "CANCELED" })],
      data,
    ),
  );
  assert.equal(result.matches.length, 2);
  assert.equal(result.matches[0].outcome, "blue");
  assert.equal(result.matches[0].blue.rankingPoints, 5);
  assert.deepEqual(result.matches[0].surrogateTeams, [1]);
  assert.deepEqual(result.matches[0].disqualifiedTeams, [2]);
  assert.equal(result.matches[1].outcome, "red");
  assert.equal(result.matches[1].red.score, 270);
  assert.equal(result.matches[1].red.rankingPoints, 1);
});
test("rank simulation never fabricates missing scores or winning probabilities", () => {
  const result = rankSimulationData("2026test", [fixture(1)], {
    season: 2026,
    teams: {},
  });
  assert.equal(result.matches[0].outcome, null);
  assert.equal(result.matches[0].red.rankingPoints, null);
  assert.equal(result.matches[0].red.score, null);
});
test("details query returns a match fixture while preserving the existing forecast response", async () => {
  const router = new ServiceRouter();
  registerPredictions(
    router,
    async () => data,
    async () => ({}),
  );
  const endpoint = router.endpoints.find(
    (e) => e.path === "/v1/analysis/qualrankingprediction",
  );
  const ctx = {
    db: { match: { findMany: async () => [fixture(1)] } },
    session: {
      tokenType: "jwt",
      user: {
        id: "test",
        teamNumber: 1,
        role: "ANALYST",
        teamSourceRule: { mode: "EXCLUDE", items: [] },
        tournamentSourceRule: { mode: "EXCLUDE", items: [] },
      },
    },
    query: { tournamentKey: "2026test" },
  };
  const old = await endpoint.handle(ctx);
  assert.ok(Array.isArray(old));
  const detailed = await endpoint.handle({
    ...ctx,
    query: { ...ctx.query, details: "true" },
  });
  assert.equal(parseRankSimulationData(detailed).matches[0].outcome, "red");
  await assert.rejects(
    endpoint.handle({
      ...ctx,
      query: { tournamentKey: "2027test", details: "true" },
    }),
    { code: "UNSUPPORTED_SEASON" },
  );
});
