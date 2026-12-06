import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createApi } from "../dist/app.js";
import { createServices } from "../dist/services/index.js";
const url = new URL(
  process.env.DATABASE_URL ?? "postgresql://localhost/missing",
);
if (
  process.env.LOVAT_DB_TEST !== "1" ||
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.pathname != "/lovat_test"
)
  throw Error("Disposable loopback lovat_test required");
const { createDb } = await import("@lovat/db");
const db = createDb(url.href);
test("official alliance partners share notes with revision checks; opponents cannot read them", async () => {
  const suffix = randomUUID(),
    base = 1300000000 + Math.floor(Math.random() * 100000),
    teams = Array.from({ length: 7 }, (_, i) => base + i),
    event = "2026notes" + suffix,
    key = event + "_qm1";
  const actor = {
    id: "notes|" + suffix,
    teamNumber: base,
    role: "SCOUTING_LEAD",
    team: { emailVerified: true },
    teamSourceRule: { mode: "INCLUDE", items: [base] },
    tournamentSourceRule: { mode: "EXCLUDE", items: [] },
  };
  const { app } = createApi({
    repository: {},
    authenticate: async () => ({}),
    ready: async () => true,
    services: {
      db,
      router: createServices({
        baseUrl: "https://test.invalid",
        commit: "test",
        analyze: async () => ({}),
      }),
      authenticate: async (token) => ({
        tokenType: token === "Bearer key" ? "apiKey" : "jwt",
        user: {
          ...actor,
          teamNumber:
            token === "Bearer partner"
              ? base + 1
              : token === "Bearer opponent"
                ? base + 3
                : token === "Bearer outsider"
                  ? base + 6
                  : base,
          role: token === "Bearer member" ? "ANALYST" : "SCOUTING_LEAD",
        },
      }),
    },
  });
  const call = (method, body, revision, token = "own", match = key) =>
    app.fetch(
      new Request("https://test.invalid/v1/manager/alliance-notes/" + match, {
        method,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          ...(revision ? { "If-Match": '"' + revision + '"' } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
  try {
    await db.season.upsert({
      where: { year: 2026 },
      create: { year: 2026 },
      update: {},
    });
    for (const number of teams) {
      await db.team.create({ data: { number, name: "Synthetic alliance" } });
      await db.registeredTeam.create({
        data: {
          number,
          code: suffix + number,
          email: number + "@example.invalid",
          emailVerified: true,
        },
      });
    }
    await db.user.create({
      data: {
        id: actor.id,
        email: suffix + "@example.invalid",
        teamNumber: base,
        role: "SCOUTING_LEAD",
      },
    });
    await db.tournament.create({
      data: { key: event, name: "Synthetic notes", seasonYear: 2026 },
    });
    await db.match.create({
      data: {
        key,
        tournamentKey: event,
        competitionLevel: "QUALIFICATION",
        setNumber: 1,
        matchNumber: 1,
      },
    });
    await db.teamMatchData.createMany({
      data: teams.slice(0, 6).map((number, i) => ({
        key: key + "_" + i,
        matchKey: key,
        tournamentKey: event,
        teamNumber: number,
        matchNumber: 1,
        matchType: "QUALIFICATION",
        alliance: i < 3 ? "RED" : "BLUE",
        station: (i % 3) + 1,
      })),
    });
    let r = await call("GET");
    assert.equal(r.status, 200);
    const initial = await r.json();
    assert.deepEqual(initial.teams.sort(), teams.slice(0, 3));
    assert.equal("id" in initial, false);
    assert.equal(
      (await call("PUT", { team: base, body: "draft" })).status,
      428,
    );
    assert.equal(
      (
        await call(
          "PUT",
          { team: base + 3, body: "opponent" },
          initial.revision,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await call(
          "PUT",
          { team: base, body: "blocked" },
          initial.revision,
          "member",
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await call(
          "PUT",
          { team: base, body: "blocked" },
          initial.revision,
          "key",
        )
      ).status,
      403,
    );
    r = await call(
      "PUT",
      { team: base + 2, body: "Partner strategy" },
      initial.revision,
    );
    assert.equal(r.status, 200);
    const saved = await r.json();
    assert.notEqual(saved.revision, initial.revision);
    r = await call("GET", undefined, undefined, "partner");
    assert.equal(r.status, 200);
    assert.equal((await r.json()).notes[base + 2], "Partner strategy");
    r = await call("GET", undefined, undefined, "opponent");
    assert.equal(r.status, 200);
    assert.deepEqual((await r.json()).notes, {});
    assert.equal(
      (await call("GET", undefined, undefined, "outsider")).status,
      403,
    );
    assert.equal(
      (await call("GET", undefined, undefined, "own", event + "_qm2")).status,
      403,
    );
    assert.equal(
      (
        await call(
          "PUT",
          { team: base, body: "Stale draft" },
          initial.revision,
          "partner",
        )
      ).status,
      412,
    );
    r = await call(
      "PUT",
      { team: base, body: "Allied edit" },
      saved.revision,
      "partner",
    );
    assert.equal(r.status, 200);
    r = await call("GET");
    const shared = await r.json();
    assert.equal(shared.notes[base], "Allied edit");
    assert.equal(shared.notes[base + 2], "Partner strategy");
  } finally {
    await db.dashboardResource.deleteMany({
      where: { teamNumber: { in: teams } },
    });
    await db.tournament.deleteMany({ where: { key: event } });
    await db.user.deleteMany({ where: { id: actor.id } });
    await db.registeredTeam.deleteMany({ where: { number: { in: teams } } });
    await db.team.deleteMany({ where: { number: { in: teams } } });
    await db.$disconnect();
  }
});
