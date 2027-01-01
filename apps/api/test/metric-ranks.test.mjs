import { test } from "node:test";
import assert from "node:assert/strict";
import { ServiceRouter } from "../dist/http/router.js";
import { registerMetricRanks } from "../dist/services/metricRanks.js";
import { analyzeTournamentRankings } from "../dist/services/analysis/index.js";
import { scope } from "./fixtures.mjs";
const actor = {
  id: "test",
  teamNumber: 8033,
  role: "ANALYST",
  team: { emailVerified: true },
  teamSourceRule: { mode: "INCLUDE", items: [8033] },
  tournamentSourceRule: { mode: "INCLUDE", items: ["2026casnf"] },
};
test("metric ranks use scoped eligible samples and competition ties within the selected event", async () => {
  const router = new ServiceRouter();
  let calls = 0;
  registerMetricRanks(router, async (scope, request) => {
    calls++;
    assert.deepEqual(scope.sources.teams, actor.teamSourceRule);
    assert.deepEqual(scope.sources.tournaments, {
      mode: "INCLUDE",
      items: ["2026casnf"],
    });
    assert.equal(request.timeline, false);
    return {
      teams: {
        1: { metrics: { totalPoints: { value: 20, samples: 2 } } },
        2: { metrics: { totalPoints: { value: 20, samples: 3 } } },
        3: { metrics: { totalPoints: { value: 10, samples: 1 } } },
        4: { metrics: { totalPoints: { value: 99, samples: 0 } } },
      },
    };
  });
  const ctx = {
    session: { user: actor, tokenType: "jwt" },
    params: { event: "2026casnf" },
    query: { metrics: "totalPoints" },
    db: {
      team: {
        findMany: async () =>
          [1, 2, 3, 4].map((number) => ({ number, name: "Team " + number })),
      },
      eventRobotBuild: { findMany: async () => [] },
      teamTournament: {
        findMany: async () =>
          [1, 2, 3, 4].map((teamNumber) => ({
            teamNumber,
          })),
      },
    },
  };
  const result = await router.endpoints[0].handle(ctx);
  assert.deepEqual(
    result.metrics.totalPoints.map((r) => [r.team, r.rank]),
    [
      [1, 1],
      [2, 1],
      [3, 3],
    ],
  );
  assert.equal(calls, 1);
  const hidden = await router.endpoints[0].handle({
    ...ctx,
    params: { event: "2026hidden" },
  });
  assert.deepEqual(hidden.metrics.totalPoints, []);
  assert.equal(calls, 1);
  await assert.rejects(
    () => router.endpoints[0].handle({ ...ctx, query: { metrics: "unknown" } }),
    (e) => e.status === 400,
  );
});

test("ranking metadata can prefer lower values and empty source scope avoids reads", async () => {
  const selection = {
    event: "2026casnf",
    season: 2026,
    metrics: [{ id: "duration", rankingDirection: "ascending" }],
  };
  const tournaments = {
    participants: async () => [
      { teamNumber: 2, name: "Two" },
      { teamNumber: 1, name: "One" },
      { teamNumber: 3, name: "Three" },
    ],
  };
  const analyze = async () => ({
    teams: {
      1: { metrics: { duration: { value: 12, samples: 1 } } },
      2: { metrics: { duration: { value: 0, samples: 1 } } },
      3: { metrics: { duration: { value: null, samples: 0 } } },
    },
  });
  const result = await analyzeTournamentRankings(
    tournaments,
    analyze,
    scope,
    selection,
  );
  assert.deepEqual(
    result.metrics.duration.map(({ team, rank }) => [team, rank]),
    [
      [2, 1],
      [1, 2],
    ],
  );
  const denied = await analyzeTournamentRankings(
    {
      participants: () => assert.fail("read participants outside source scope"),
    },
    () => assert.fail("analyzed reports outside source scope"),
    {
      ...scope,
      sources: { ...scope.sources, teams: { mode: "INCLUDE", items: [] } },
    },
    selection,
  );
  assert.deepEqual(denied.metrics.duration, []);
});
