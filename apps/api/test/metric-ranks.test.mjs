import { test } from "node:test";
import assert from "node:assert/strict";
import { ServiceRouter } from "../dist/http/router.js";
import { registerMetricRanks } from "../dist/services/metricRanks.js";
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
      teamTournament: {
        findMany: async () =>
          [1, 2, 3, 4].map((teamNumber) => ({
            teamNumber,
            team: { name: "Team " + teamNumber },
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
