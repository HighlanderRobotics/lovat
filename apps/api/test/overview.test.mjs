import { test } from "node:test";
import assert from "node:assert/strict";
import { ServiceRouter } from "../dist/http/router.js";
import { registerOverview, provisionalXP } from "../dist/services/overview.js";
import { createPublicStatisticsReader } from "../dist/official.js";
import { calculateOpr } from "../dist/services/analysis/opr.js";
test("OPR fits alliance scores and handles an incomplete qualification schedule", () => {
  const ratings = calculateOpr([
    { teams: [1, 2, 3], score: 60 },
    { teams: [1, 2, 4], score: 70 },
    { teams: [1, 3, 4], score: 80 },
    { teams: [2, 3, 4], score: 90 },
  ]);
  for (const team of [1, 2, 3, 4])
    assert.ok(Math.abs(ratings.get(team) - team * 10) < 0.001);
  assert.ok(
    Math.abs(calculateOpr([{ teams: [1, 2, 3], score: 60 }]).get(1) - 20) <
      0.001,
  );
  assert.equal(calculateOpr([]).get(1), undefined);
});
test("provisional expected points weights recent matches and ignores missing samples", () => {
  assert.equal(provisionalXP([10, 20, 30]), 23);
  assert.equal(provisionalXP([NaN, 10]), 10);
  assert.equal(provisionalXP([]), null);
});
test("overview never widens the event or source-team filter", async () => {
  const router = new ServiceRouter();
  let calls = 0;
  registerOverview(
    router,
    async (scope) => {
      calls++;
      assert.deepEqual(scope.sources.teams, { mode: "INCLUDE", items: [8033] });
      assert.deepEqual(scope.sources.tournaments, {
        mode: "INCLUDE",
        items: ["2026casnf"],
      });
      return {
        teams: {
          8033: {
            metrics: {
              rawLovatScore: { value: 15, samples: 1 },
              totalPoints: { value: 10, samples: 1 },
              autoPoints: { value: 0, samples: 1 },
              teleopPoints: { value: 10, samples: 0 },
            },
            timeline: [{ metrics: { totalPoints: { value: 10, samples: 1 } } }],
          },
        },
      };
    },
    async () => 14,
  );
  const ctx = {
    db: {
      match: {
        findMany: async ({ where }) => {
          assert.equal(where.competitionLevel, "QUALIFICATION");
          assert.equal(where.status, "COMPLETED");
          return [
            {
              alliances: [{ color: "RED", score: 36 }],
              teamSlots: [8033, 254, 1323].map((teamNumber) => ({
                color: "unused",
                alliance: "RED",
                teamNumber,
              })),
            },
          ];
        },
      },
    },
    session: {
      user: {
        id: "test",
        teamNumber: 8033,
        role: "ANALYST",
        teamSourceRule: { mode: "INCLUDE", items: [8033] },
        tournamentSourceRule: { mode: "INCLUDE", items: ["2026casnf"] },
      },
    },
    params: { team: "8033" },
    query: { tournamentKey: "2026casnf" },
  };
  const result = await router.endpoints[0].handle(ctx);
  assert.equal(result.xp, 10);
  assert.equal(result.rawLovatScore, 15);
  assert.ok(Math.abs(result.opr - 12) < 0.001);
  assert.equal(result.averageTotal, 10);
  assert.equal(result.averageAuto, 0);
  assert.equal(result.averageTeleop, null);
  ctx.query.tournamentKey = "2026nvlv";
  const hidden = await router.endpoints[0].handle(ctx);
  assert.equal(calls, 1);
  assert.equal(hidden.rawLovatScore, null);
  assert.equal(hidden.xp, null);
});
test("public EPA reads deduplicate, cache, and keep outages separate from scouting", async () => {
  let calls = 0;
  const reader = createPublicStatisticsReader(async () => {
    calls++;
    return Response.json({ epa: { total_points: 42 } });
  });
  assert.deepEqual(
    await Promise.all([reader(8033, "2026casnf"), reader(8033, "2026casnf")]),
    [42, 42],
  );
  assert.equal(calls, 1);
  const failed = createPublicStatisticsReader(
    async () => new Response("", { status: 503 }),
  );
  assert.equal(await failed(8033, "2026casnf"), null);
});
