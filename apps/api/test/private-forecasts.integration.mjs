import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createApi } from "../dist/app.js";
import { createServices } from "../dist/services/index.js";
import { createDb } from "@lovat/db";
const url = new URL(
  process.env.DATABASE_URL ?? "postgresql://localhost/missing",
);
if (
  process.env.LOVAT_DB_TEST !== "1" ||
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.pathname !== "/lovat_test"
)
  throw Error("Disposable loopback database required");
const db = createDb(url.href);
test("own-team forecast snapshots are immutable, source and event scoped, pre-match only, and evaluated with verified timing", async () => {
  const uid = randomUUID(),
    event = "2026forecast" + uid,
    number = 1450000000 + Math.floor(Math.random() * 100000),
    teams = Array.from({ length: 6 }, (_, i) => number + i),
    actors = ["lead", "other", "analyst"].map((name, i) => ({
      id: name + uid,
      teamNumber: i === 1 ? teams[1] : teams[0],
      role: i === 2 ? "ANALYST" : "SCOUTING_LEAD",
      team: { emailVerified: true },
      teamSwitchRevision: 0,
      teamSourceRule: { mode: "EXCLUDE", items: [] },
      tournamentSourceRule: { mode: "EXCLUDE", items: [] },
    }));
  const now = Date.now();
  const keys = [1, 2, 3, 4].map((m) => event + "_qm" + m);
  let calls = 0,
    withhold = false;
  const { app } = createApi({
    repository: {},
    authenticate: async () => ({}),
    ready: async () => true,
    services: {
      db,
      router: createServices({
        baseUrl: "https://test.invalid",
        commit: "test",
        analyze: async (scope, request) => {
          calls++;
          assert.equal(scope.teamNumber, number);
          assert.deepEqual(scope.sources.teams, {
            mode: "INCLUDE",
            items: [number],
          });
          assert.deepEqual(scope.sources.tournaments, {
            mode: "INCLUDE",
            items: [event],
          });
          assert.equal(request.matchKeys.length, 12);
          assert.ok(
            request.matchKeys.every(
              (k) => k.startsWith(keys[0] + "_") || k.startsWith(keys[1] + "_"),
            ),
          );
          return {
            season: 2026,
            teams: Object.fromEntries(
              teams.map((team, i) => [
                team,
                {
                  metrics: {},
                  timeline: [1, 0]
                    .map((n) => ({
                      matchKey: keys[n] + "_" + i,
                      tournamentKey: event,
                      metrics: {
                        totalPoints: {
                          value:
                            withhold && i === 0 && n === 0
                              ? null
                              : i === 0
                                ? 0
                                : i * 10,
                          samples: withhold && i === 0 && n === 0 ? 0 : 1,
                          version: 1,
                        },
                      },
                    }))
                    .concat([
                      {
                        matchKey: keys[3] + "_" + i,
                        tournamentKey: event,
                        metrics: {
                          totalPoints: { value: 999, samples: 1, version: 1 },
                        },
                      },
                    ]),
                },
              ]),
            ),
          };
        },
      }),
      authenticate: async (token) => ({
        tokenType: token === "Bearer key" ? "apiKey" : "jwt",
        user: actors[
          token === "Bearer other" ? 1 : token === "Bearer analyst" ? 2 : 0
        ],
      }),
    },
  });
  const call = (method, body, token = "lead", target = event) =>
    app.fetch(
      new Request(
        "https://test.invalid/v1/manager/forecast-history/" + target,
        {
          method,
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        },
      ),
    );
  try {
    await db.season.upsert({
      where: { year: 2026 },
      create: { year: 2026 },
      update: {},
    });
    for (const team of teams)
      await db.team.create({
        data: { number: team, name: "Synthetic forecast robot" },
      });
    for (const team of teams.slice(0, 2))
      await db.registeredTeam.create({
        data: {
          number: team,
          code: uid + team,
          email: team + "@example.invalid",
          emailVerified: true,
        },
      });
    for (const actor of actors)
      await db.user.create({
        data: {
          id: actor.id,
          email: actor.id + "@example.invalid",
          teamNumber: actor.teamNumber,
          role: actor.role,
        },
      });
    await db.tournament.create({
      data: {
        key: event,
        name: "Synthetic forecast",
        seasonYear: 2026,
        officialDataUpdatedAt: new Date(now),
      },
    });
    for (let m = 0; m < keys.length; m++) {
      const complete = m < 2;
      await db.match.create({
        data: {
          key: keys[m],
          tournamentKey: event,
          competitionLevel: "QUALIFICATION",
          setNumber: 1,
          matchNumber: m + 1,
          status: complete ? "COMPLETED" : "SCHEDULED",
          scheduledTime: new Date(now + (complete ? -10000 : 600000)),
          actualTime: complete ? new Date(now - 10000) : null,
          postResultTime: complete ? new Date(now - 5000) : null,
          alliances: {
            create: [
              { color: "RED", score: complete ? 80 : null },
              { color: "BLUE", score: complete ? 100 : null },
            ],
          },
        },
      });
      await db.teamMatchData.createMany({
        data: teams.map((team, i) => ({
          key: keys[m] + "_" + i,
          tournamentKey: event,
          teamNumber: team,
          matchKey: keys[m],
          matchNumber: m + 1,
          matchType: "QUALIFICATION",
          alliance: i < 3 ? "RED" : "BLUE",
          station: (i % 3) + 1,
        })),
      });
    }
    assert.equal((await call("GET", undefined, "key")).status, 403);
    assert.equal((await call("POST", { matchKey: keys[0] })).status, 409);
    assert.equal(
      (await call("POST", { matchKey: keys[2] }, "analyst")).status,
      403,
    );
    const list = await (await call("GET")).json();
    assert.deepEqual(
      list.candidates.map((m) => m.matchKey),
      keys.slice(2),
    );
    withhold = true;
    assert.equal((await call("POST", { matchKey: keys[2] })).status, 422);
    withhold = false;
    const result = await call("POST", { matchKey: keys[2] });
    assert.equal(result.status, 201);
    const snapshot = await result.json();
    assert.equal(snapshot.redEstimate, 30);
    assert.equal(snapshot.blueEstimate, 120);
    assert.equal(snapshot.lineup[0].matches, 2);
    assert.deepEqual(
      await (await call("POST", { matchKey: keys[2] })).json(),
      snapshot,
    );
    assert.equal(calls, 2);
    assert.equal(
      (await (await call("GET", undefined, "other")).json()).rows.length,
      0,
    );
    assert.equal(
      (await (await call("GET", undefined, "analyst")).json()).rows[0].status,
      "pending",
    );
    await db.user.update({
      where: { id: actors[2].id },
      data: { teamSourceRule: { mode: "EXCLUDE", items: [number] } },
    });
    assert.equal((await call("GET", undefined, "analyst")).status, 403);
    await db.user.update({
      where: { id: actors[2].id },
      data: {
        teamSourceRule: { mode: "EXCLUDE", items: [] },
        tournamentSourceRule: { mode: "EXCLUDE", items: [event] },
      },
    });
    assert.equal((await call("GET", undefined, "analyst")).status, 403);
    await db.user.update({
      where: { id: actors[2].id },
      data: { tournamentSourceRule: { mode: "EXCLUDE", items: [] } },
    });
    const captureTime = Date.parse(snapshot.capturedAt);
    await new Promise((r) => setTimeout(r, 30));
    await db.match.update({
      where: { key: keys[2] },
      data: {
        status: "COMPLETED",
        actualTime: new Date(captureTime + 1),
        postResultTime: new Date(),
      },
    });
    await db.matchAlliance.update({
      where: { matchKey_color: { matchKey: keys[2], color: "RED" } },
      data: { score: 32 },
    });
    await db.matchAlliance.update({
      where: { matchKey_color: { matchKey: keys[2], color: "BLUE" } },
      data: { score: 118 },
    });
    let row = (await (await call("GET")).json()).rows[0];
    assert.equal(row.status, "scored");
    assert.equal(row.actualRed, 32);
    assert.equal(row.actualBlue, 118);
    await db.match.update({
      where: { key: keys[2] },
      data: { actualTime: new Date(captureTime - 1) },
    });
    row = (await (await call("GET")).json()).rows[0];
    assert.equal(row.status, "capture_not_before_start");
    assert.equal(row.actualRed, null);
    await db.match.update({
      where: { key: keys[2] },
      data: { actualTime: new Date(captureTime + 1) },
    });
    const build = await db.eventRobotBuild.create({
      data: {
        tournamentKey: event,
        teamNumber: teams[0],
        parentTeamNumber: teams[1],
        providerParticipantKey: "frc" + teams[1] + "B",
        variant: "B",
        displayName: teams[1] + "B",
      },
    });
    await db.teamMatchData.update({
      where: { key: keys[2] + "_0" },
      data: { robotBuildId: build.id },
    });
    row = (await (await call("GET")).json()).rows[0];
    assert.equal(row.status, "lineup_changed");
    assert.equal(row.actualRed, null);
    await db.user.update({
      where: { id: actors[0].id },
      data: { teamNumber: teams[1], teamSwitchRevision: 1 },
    });
    assert.equal((await call("GET")).status, 409);
  } finally {
    await db.dashboardResource.deleteMany({
      where: { teamNumber: { in: teams }, kind: "private-forecast-v1" },
    });
    await db.teamMatchData.deleteMany({ where: { tournamentKey: event } });
    await db.tournament.deleteMany({ where: { key: event } });
    await db.user.deleteMany({
      where: { id: { in: actors.map((a) => a.id) } },
    });
    await db.registeredTeam.deleteMany({ where: { number: { in: teams } } });
    await db.team.deleteMany({ where: { number: { in: teams } } });
    await db.$disconnect();
  }
});
