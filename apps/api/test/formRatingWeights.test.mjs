import { test } from "node:test";
import assert from "node:assert/strict";
import {
  authorizedFormRatings,
  customWeightForTeam,
  customWeightStats,
} from "../dist/services/formRatingWeights.js";
const event = "2026test";
const metricId = JSON.stringify(["f", 1, "rating", 0, 10, "team"]);
const question = {
  id: "rating",
  kind: "Rating",
  title: "Drive",
  minimum: 0,
  maximum: 10,
  maxPhotos: 1,
  options: [],
  required: true,
  hint: "",
};
const response = (id, team, rating, tournamentKey) => ({
  id,
  formId: "f",
  version: 1,
  team,
  match: null,
  alliance: null,
  scouter: "x",
  receivedAt: "2026-01-01T00:00:00.000Z",
  answers: { rating },
  questions: [question],
  ...(tournamentKey ? { tournamentKey } : {}),
});
const form = {
  id: "f",
  name: "Pit",
  target: "team",
  description: "",
  owner: "Lead",
  questions: [question],
  version: 1,
  committed: true,
  acceptResponses: true,
  responses: [],
  assignments: {},
  shifts: [],
};
function setup() {
  const user = {
    id: "u",
    role: "SCOUTING_LEAD",
    teamNumber: 8033,
    team: { emailVerified: true },
    teamSourceRule: { mode: "INCLUDE", items: [8033] },
    tournamentSourceRule: { mode: "INCLUDE", items: [event] },
  };
  let reads = [];
  const db = {
    dashboardResource: {
      findMany: async ({ where }) => {
        reads.push(where);
        assert.equal(where.teamNumber, 8033);
        if (where.kind === "forms") {
          if (!where.id.in.includes("f")) return [];
          return [{ payload: form }];
        }
        assert.equal(where.kind, "form-response:f");
        return [
          response("one", 111, 0, event),
          response("two", 222, 10, event),
          response("old", 111, 10),
          response("other", 111, 10, "2026other"),
        ].map((payload) => ({ payload }));
      },
    },
    teamTournament: {
      findMany: async ({ where }) => {
        assert.equal(where.tournamentKey, event);
        return [111, 222, 333].map((teamNumber) => ({ teamNumber }));
      },
    },
  };
  return { ctx: { db, session: { user } }, reads, user };
}
test("weighted pit evidence is authorized, event-scoped, and missing stays missing", async () => {
  const { ctx, reads } = setup();
  const result = await authorizedFormRatings(
    ctx,
    event,
    [],
    [{ id: metricId, weight: 4 }],
  );
  assert.deepEqual(reads[0].OR, [{ private: false }, { ownerId: "u" }]);
  const stats = customWeightStats(result, [111, 222, 333]);
  assert.equal(customWeightForTeam(stats, 111).breakdown[0].result, -4);
  assert.equal(customWeightForTeam(stats, 222).breakdown[0].result, 4);
  assert.equal(customWeightForTeam(stats, 333).complete, false);
  assert.equal(customWeightForTeam(stats, 111).flags[0].result, 1);
});
test("disallowed sources and unknown metric are rejected", async () => {
  const { ctx, user, reads } = setup();
  user.teamSourceRule = { mode: "EXCLUDE", items: [8033] };
  await assert.rejects(
    authorizedFormRatings(ctx, event, [], [{ id: metricId, weight: 4 }]),
    /selected sources/,
  );
  assert.equal(reads.length, 0);
  user.teamSourceRule = { mode: "INCLUDE", items: [8033] };
  await assert.rejects(
    authorizedFormRatings(
      ctx,
      event,
      [],
      [
        {
          id: JSON.stringify(["foreign", 1, "rating", 0, 10, "team"]),
          weight: 4,
        },
      ],
    ),
    /unavailable/,
  );
});
