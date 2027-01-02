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

test("all metric card trends are event-scoped, chronological and preserve missing versus zero", async () => {
  const router = new ServiceRouter();
  const event = "2026cacg";
  const key = (number) => event + "_qm" + number + "_0";
  const slot = (number) => ({
    key: key(number),
    matchType: "QUALIFICATION",
    matchNumber: number,
    match: { status: "COMPLETED", displayOrder: null },
  });
  const point = (number, value, samples = 1) => ({
    matchKey: key(number),
    tournamentKey: event,
    metrics: {
      totalPoints: { value, samples },
      driverAbility: { value: 4, samples: 1 },
    },
  });
  let reads = 0;
  registerOverview(
    router,
    async (scope, request) => {
      reads++;
      assert.deepEqual(scope.sources.teams, { mode: "INCLUDE", items: [8033] });
      assert.deepEqual(scope.sources.tournaments, {
        mode: "INCLUDE",
        items: [event],
      });
      assert.equal(request.timeline, true);
      assert.ok(request.metrics.includes("l3StartTime"));
      assert.ok(request.metrics.includes("totalBallsFed"));
      return {
        teams: {
          8033: {
            metrics: {
              totalPoints: { value: 10, samples: 2 },
              driverAbility: { value: 4, samples: 3 },
              l3StartTime: { value: 0, samples: 0 },
            },
            timeline: [point(1, 0), point(10, 20), point(2, 0, 0)],
          },
        },
      };
    },
    async () => null,
  );
  const ctx = {
    db: {
      match: {
        findMany: async ({ where, orderBy }) => {
          assert.equal(where.competitionLevel, "QUALIFICATION");
          assert.deepEqual(orderBy, { matchNumber: "asc" });
          return [
            {
              alliances: [{ color: "RED", score: 30 }],
              teamSlots: [8033, 2, 3].map((teamNumber) => ({
                alliance: "RED",
                teamNumber,
              })),
            },
            {
              alliances: [{ color: "RED", score: 60 }],
              teamSlots: [8033, 2, 4].map((teamNumber) => ({
                alliance: "RED",
                teamNumber,
              })),
            },
            {
              alliances: [{ color: "RED", score: 80 }],
              teamSlots: [2, 3, 4].map((teamNumber) => ({
                alliance: "RED",
                teamNumber,
              })),
            },
          ];
        },
      },
      teamMatchData: {
        findMany: async ({ where }) => {
          assert.equal(where.tournamentKey, event);
          assert.equal(where.teamNumber, 8033);
          return [
            slot(10),
            slot(1),
            slot(3),
            slot(2),
            { ...slot(11), match: { status: "SCHEDULED", displayOrder: null } },
          ];
        },
      },
      scoutReport: {
        findMany: async ({ where, distinct }) => {
          assert.deepEqual(distinct, ["teamMatchKey"]);
          assert.deepEqual(where.AND[0].scouter.sourceTeamNumber, {
            in: [8033],
          });
          assert.equal(where.AND[1].teamMatchData.tournamentKey, event);
          assert.equal(where.AND[1].noShow, true);
          return [{ teamMatchKey: key(3) }, { teamMatchKey: key(3) }];
        },
      },
    },
    session: {
      user: {
        id: "test",
        teamNumber: 8033,
        role: "ANALYST",
        teamSourceRule: { mode: "INCLUDE", items: [8033] },
        tournamentSourceRule: { mode: "INCLUDE", items: [event] },
      },
    },
    params: { team: "8033" },
    query: { tournamentKey: event, metricCards: "true" },
  };
  const result = await router.endpoints[0].handle(ctx);
  const cards = result.metricCards;
  assert.deepEqual(cards.totalPoints, {
    value: 10,
    observations: [0, null, null, 20],
    samples: 2,
    kind: "match",
  });
  assert.deepEqual(cards.l3StartTime, {
    value: null,
    observations: [null, null, null, null],
    samples: 0,
    kind: "match",
  });
  assert.deepEqual(cards.noShows, {
    value: 1,
    observations: [0, 0, 1, 1],
    samples: 4,
    kind: "cumulative",
  });
  assert.equal(cards.opr.observations.length, 3);
  assert.equal(cards.opr.observations.at(-1), result.opr);
  assert.ok(Object.keys(cards).length >= 24);
  ctx.query.tournamentKey = "2026nvlv";
  const hidden = await router.endpoints[0].handle(ctx);
  assert.equal(reads, 1);
  assert.equal(hidden.metricCards.totalPoints.value, null);
  assert.deepEqual(hidden.metricCards.totalPoints.observations, []);
  assert.equal(hidden.metricCards.noShows.value, null);
});
