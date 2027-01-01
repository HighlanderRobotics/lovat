import assert from "node:assert/strict";
import { test } from "node:test";
import { districtPointsResponse } from "@lovat/api";
import { ServiceRouter } from "../dist/http/router.js";
import { registerCatalog } from "../dist/services/catalog.js";

test("event district points read is session protected and returns validated stored provider snapshots", async () => {
  const router = new ServiceRouter();
  registerCatalog(router);
  const route = router.endpoints.find(
    (entry) =>
      entry.path === "/v1/manager/tournament/:tournament/districtpoints",
  );
  assert.equal(route.policy, "session");
  const components = {
    qual_points: 9,
    alliance_points: 12,
    elim_points: 20,
    award_points: 5,
    total: 46,
  };
  const fetchedAt = new Date("2026-04-01T00:00:00Z");
  const event = {
    key: "2026casnf",
    districtPoints: { points: { frc8033: components } },
    districtPointsUpdatedAt: fetchedAt,
    district: {
      key: "2026ca",
      name: "California",
      seasonYear: 2026,
      pointsRankings: [
        {
          team_key: "frc8033",
          rank: 5,
          rookie_bonus: 0,
          point_total: 46,
          event_points: [
            { ...components, event_key: "2026casnf", district_cmp: false },
          ],
        },
      ],
      pointsRankingsUpdatedAt: fetchedAt,
      advancement: null,
      advancementUpdatedAt: null,
    },
  };
  let found = event;
  const context = {
    db: {
      tournament: {
        findUnique: async (query) => {
          assert.equal(query.where.key, event.key);
          return found;
        },
      },
    },
    params: { tournament: event.key },
  };
  const response = districtPointsResponse.parse(await route.handle(context));
  assert.equal(response.event.points.points.frc8033.total, 46);
  assert.equal(response.district.rankings[0].rank, 5);
  assert.equal(response.district.advancement, null);
  found = { ...event, districtPoints: { invalid: true }, district: null };
  const unavailable = districtPointsResponse.parse(await route.handle(context));
  assert.equal(unavailable.event.points, null);
  assert.equal(unavailable.district, null);
  found = null;
  await assert.rejects(() => route.handle(context), /TOURNAMENT_NOT_FOUND/);
});
