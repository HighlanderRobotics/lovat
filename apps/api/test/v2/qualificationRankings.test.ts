import { expect, test } from "bun:test";
import { ServiceRouter, type Context } from "../../src/http/router.js";
import { registerEventRankings } from "../../src/services/eventRankings.js";

test("Dashboard ranking endpoints share ordered qualification score and record results", async () => {
  const router = new ServiceRouter();
  registerEventRankings(router);
  const db = {
    tournament: {
      findUnique: async ({ where, select }) => {
        expect(where.key).toBe("2026test");
        expect(select.matches.where).toEqual({
          competitionLevel: "QUALIFICATION",
          status: "COMPLETED",
        });
        return {
          teams: [1, 2, 3, 4].map((teamNumber) => ({ teamNumber })),
          matches: [
            {
              winningAlliance: "RED",
              alliances: [
                { color: "RED", score: 80 },
                { color: "BLUE", score: 50 },
              ],
              teamSlots: [
                {
                  teamNumber: 1,
                  alliance: "RED",
                  surrogate: false,
                  disqualified: false,
                },
                {
                  teamNumber: 2,
                  alliance: "BLUE",
                  surrogate: false,
                  disqualified: false,
                },
                {
                  teamNumber: 3,
                  alliance: "RED",
                  surrogate: true,
                  disqualified: false,
                },
              ],
            },
            {
              winningAlliance: null,
              alliances: [
                { color: "RED", score: 0 },
                { color: "BLUE", score: 0 },
              ],
              teamSlots: [
                {
                  teamNumber: 1,
                  alliance: "RED",
                  surrogate: false,
                  disqualified: false,
                },
              ],
            },
          ],
        };
      },
    },
  };
  const context = { params: { event: "2026test" }, db } as unknown as Context;
  const [scores, records] = await Promise.all(
    router.endpoints.map((endpoint) => {
      expect(endpoint.policy).toBe("session");
      return endpoint.handle(context);
    }),
  );
  expect(scores).toMatchObject([
    { teamNumber: 2, rank: 1, value: 50 },
    { teamNumber: 1, rank: 2, value: 40, includedMatches: 2 },
    { teamNumber: 3, rank: null, value: null, excludedMatches: 1 },
    { teamNumber: 4, rank: null, value: null, includedMatches: 0 },
  ]);
  expect(records).toMatchObject([
    {
      teamNumber: 1,
      rank: 1,
      value: 0.75,
      record: { wins: 1, losses: 0, ties: 1 },
    },
    { teamNumber: 2, rank: 2, value: 0 },
    { teamNumber: 3, rank: null, value: null },
    { teamNumber: 4, rank: null, value: null },
  ]);
});
