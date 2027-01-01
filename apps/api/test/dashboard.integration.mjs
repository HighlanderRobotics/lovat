import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createApi } from "../dist/app.js";
import { createServices } from "../dist/services/index.js";
import { savePostMatchResponse } from "../dist/services/postMatch.js";
const url = new URL(
  process.env.DATABASE_URL ?? "postgresql://localhost/missing",
);
if (
  process.env.LOVAT_DB_TEST !== "1" ||
  !["127.0.0.1", "localhost"].includes(url.hostname) ||
  url.pathname != "/lovat_test"
)
  throw new Error(
    "Use a disposable loopback lovat_test database with LOVAT_DB_TEST=1",
  );
const { createDb } = await import("@lovat/db");
const db = createDb(url.href);
test("Dashboard resources enforce roles, tenants, CAS and concurrent retry receipts", async () => {
  const suffix = randomUUID();
  const own = 1200000000 + Math.floor(Math.random() * 1000000);
  const other = own + 1;
  const actor = {
    id: "dashboard|" + suffix,
    teamNumber: own,
    role: "SCOUTING_LEAD",
    team: { emailVerified: true },
    teamSourceRule: { mode: "EXCLUDE", items: [] },
    tournamentSourceRule: { mode: "EXCLUDE", items: [] },
  };
  const { app } = createApi({
    repository: {},
    authenticate: async () => ({}),
    ready: async () => true,
    services: {
      db,
      router: createServices({
        baseUrl: "https://api.example",
        commit: "test",
        analyze: async () => ({}),
      }),
      authenticate: async (auth) => ({
        tokenType: auth === "Bearer key" ? "apiKey" : "jwt",
        user:
          auth === "Bearer member"
            ? { ...actor, role: "ANALYST" }
            : auth === "Bearer other"
              ? { ...actor, teamNumber: other }
              : actor,
      }),
    },
  });
  async function call(method, path, body, headers = {}, token = "admin") {
    return app.fetch(
      new Request("https://api.example/v1/manager/workspace/" + path, {
        method,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
  }
  const form = {
    id: randomUUID(),
    name: "Example form",
    description: "Synthetic test",
    target: "team",
    owner: "Example admin",
    questions: [],
    version: 0,
    acceptResponses: false,
    committed: false,
    responses: [],
    assignments: {},
    shifts: [],
    local: false,
  };
  const initial = { "If-Match": '"new"', "Idempotency-Key": randomUUID() };
  try {
    for (const n of [own, other]) {
      await db.team.create({
        data: { number: n, name: "Synthetic Dashboard Test" },
      });
      await db.registeredTeam.create({
        data: {
          number: n,
          code: suffix + n,
          email: n + "@example.invalid",
          emailVerified: true,
        },
      });
    }
    await db.user.create({
      data: {
        id: actor.id,
        email: suffix + "@example.invalid",
        teamNumber: own,
        role: "SCOUTING_LEAD",
      },
    });
    const memberId = "member|" + suffix;
    await db.user.create({
      data: {
        id: memberId,
        email: "member-" + suffix + "@example.invalid",
        teamNumber: own,
        role: "ANALYST",
      },
    });
    const management = async (method, path, body, token = "admin") =>
      app.fetch(
        new Request("https://api.example" + path, {
          method,
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      );
    const sourceRules = {
      teamSourceRule: { mode: "EXCLUDE", items: [other] },
      tournamentSourceRule: { mode: "EXCLUDE", items: [] },
    };
    assert.equal(
      (await management("PUT", "/v1/manager/settings/sources", sourceRules))
        .status,
      200,
    );
    assert.deepEqual(
      (await db.user.findUnique({ where: { id: actor.id } })).teamSourceRule,
      sourceRules.teamSourceRule,
    );
    assert.equal(
      (
        await management(
          "PUT",
          "/v1/manager/users/" + encodeURIComponent(memberId),
          { username: "Renamed" },
          "member",
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await management(
          "PUT",
          "/v1/manager/users/" + encodeURIComponent(memberId),
          { username: "Renamed" },
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await management(
          "DELETE",
          "/v1/manager/users/" + encodeURIComponent(actor.id),
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await management(
          "DELETE",
          "/v1/manager/users/" + encodeURIComponent(memberId),
        )
      ).status,
      200,
    );
    assert.equal(
      (await db.user.findUnique({ where: { id: memberId } })).teamNumber,
      null,
    );
    const tournament = "2026-dashboard-" + suffix;
    await db.tournament.create({
      data: { key: tournament, name: "Synthetic API test" },
    });
    const scout = randomUUID(),
      foreignScout = randomUUID();
    await db.scouter.create({
      data: { uuid: scout, sourceTeamNumber: own, name: "Synthetic own scout" },
    });
    await db.scouter.create({
      data: {
        uuid: foreignScout,
        sourceTeamNumber: other,
        name: "Synthetic foreign scout",
      },
    });
    const postMatchPath = "post-match/post-match";
    const question = {
      id: "rating",
      title: "Private team question",
      hint: "",
      kind: "Rating",
      required: true,
      minimum: 1,
      maximum: 5,
      maxPhotos: 1,
      options: [],
    };
    const definition = { id: "post-match", questions: [question] };
    const createHeaders = () => ({
      "If-Match": '"new"',
      "Idempotency-Key": randomUUID(),
    });
    assert.equal(
      (await call("PUT", postMatchPath, definition, createHeaders(), "member"))
        .status,
      403,
    );
    assert.equal(
      (
        await call(
          "PUT",
          postMatchPath,
          {
            ...definition,
            questions: Array.from({ length: 6 }, (_, i) => ({
              ...question,
              id: String(i),
            })),
          },
          createHeaders(),
        )
      ).status,
      400,
    );
    const definitionResponse = await call(
      "PUT",
      postMatchPath,
      definition,
      createHeaders(),
    );
    assert.equal(definitionResponse.status, 200);
    const { revision } = await definitionResponse.json();
    assert.equal(
      (await call("GET", postMatchPath, undefined, {}, "other")).status,
      404,
    );
    const collectionQuestions = async (n) =>
      (
        await app.fetch(
          new Request("https://api.example/collection/post-match-questions", {
            headers: { "X-Team-Code": suffix + n },
          }),
        )
      ).json();
    assert.equal(
      (await collectionQuestions(own)).questions[0].title,
      question.title,
    );
    assert.equal(await collectionQuestions(other), null);
    const privateReport = {
      uuid: randomUUID(),
      scouterUuid: scout,
      teamNumber: 254,
      tournamentKey: tournament,
      matchType: "QUALIFICATION",
      matchNumber: 1,
    };
    const custom = { revision, answers: { rating: 4 } };
    await assert.rejects(
      db.$transaction((tx) =>
        savePostMatchResponse(tx, other, privateReport, custom),
      ),
    );
    await db.$transaction((tx) =>
      savePostMatchResponse(tx, own, privateReport, custom),
    );
    const privatePath = "/v1/manager/post-match-responses";
    const ownResponses = await (await management("GET", privatePath)).json();
    assert.equal(ownResponses.items[0].answers.rating, 4);
    assert.deepEqual(
      (await (await management("GET", privatePath, undefined, "other")).json())
        .items,
      [],
    );
    assert.equal(
      (await management("GET", privatePath, undefined, "key")).status,
      403,
    );
    const nextDefinition = { ...definition, questions: [] };
    assert.equal(
      (
        await call("PUT", postMatchPath, nextDefinition, {
          "If-Match": JSON.stringify(revision),
          "Idempotency-Key": randomUUID(),
        })
      ).status,
      200,
    );
    assert.equal(
      (await (await management("GET", privatePath)).json()).items[0]
        .questions[0].title,
      question.title,
    );
    const shiftPath = "/v1/manager/tournament/" + tournament + "/scoutershifts";
    const originalPlan = await (await management("GET", shiftPath)).json();
    const shift = {
      uuid: randomUUID(),
      startMatchOrdinalNumber: 1,
      endMatchOrdinalNumber: 10,
      team1: [scout],
      team2: [],
      team3: [],
      team4: [],
      team5: [],
      team6: [],
    };
    const plan = { expectedHash: originalPlan.hash, shifts: [shift] };
    assert.equal(
      (await management("PUT", shiftPath, plan, "member")).status,
      403,
    );
    assert.equal((await management("PUT", shiftPath, plan)).status, 200);
    assert.equal(
      (await management("PUT", shiftPath, plan)).status,
      200,
      "Identical retries do not rewrite the plan",
    );
    assert.equal(
      (
        await management("PUT", shiftPath, {
          ...plan,
          shifts: [{ ...shift, endMatchOrdinalNumber: 11 }],
        })
      ).status,
      412,
    );
    const now = await (await management("GET", shiftPath)).json();
    assert.equal(
      (
        await management("PUT", shiftPath, {
          expectedHash: now.hash,
          shifts: [{ ...shift, team1: [foreignScout] }],
        })
      ).status,
      403,
    );
    assert.equal(
      await db.scouterScheduleShift.count({
        where: { tournamentKey: tournament },
      }),
      1,
    );
    assert.equal(
      (
        await management("PUT", shiftPath, {
          expectedHash: now.hash,
          shifts: [shift, { ...shift, uuid: randomUUID() }],
        })
      ).status,
      400,
    );
    await db.tournament.delete({ where: { key: tournament } });
    for (const [eligibleScouterIds, status] of [
      [[foreignScout], 403],
      [[scout, scout], 400],
    ]) {
      assert.equal(
        (
          await call(
            "PUT",
            "forms/" + form.id,
            { ...form, eligibleScouterIds },
            initial,
          )
        ).status,
        status,
      );
    }
    form.eligibleScouterIds = [scout];
    const [a, b] = await Promise.all([
      call("PUT", "forms/" + form.id, form, initial),
      call("PUT", "forms/" + form.id, form, initial),
    ]);
    assert.equal(a.status, 200, await a.clone().text());
    assert.equal(b.status, 200);
    const saved = await a.json();
    assert.deepEqual(await b.json(), saved);
    assert.equal(
      await db.dashboardResourceRevision.count({
        where: { teamNumber: own, kind: "forms", resourceId: form.id },
      }),
      1,
    );
    assert.equal(
      (
        await call(
          "PUT",
          "forms/" + form.id,
          { ...form, name: "Different" },
          initial,
        )
      ).status,
      409,
    );
    assert.equal(
      (await call("GET", "forms/" + form.id, undefined, {}, "other")).status,
      404,
    );
    assert.deepEqual(
      (await (await call("GET", "forms", undefined, {}, "other")).json()).items,
      [],
    );
    assert.equal(
      (await call("GET", "forms/" + form.id, undefined, {}, "member")).status,
      200,
    );
    const edit = {
      "If-Match": '"' + saved.revision + '"',
      "Idempotency-Key": randomUUID(),
    };
    assert.equal(
      (
        await call(
          "PUT",
          "forms/" + form.id,
          { ...form, name: "Renamed" },
          edit,
          "member",
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await call(
          "PUT",
          "forms/" + form.id,
          { ...form, name: "Renamed" },
          edit,
          "key",
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await call(
          "PUT",
          "forms/" + form.id,
          { ...form, name: "Renamed" },
          { "Idempotency-Key": randomUUID() },
        )
      ).status,
      428,
    );
    const changed = await call(
      "PUT",
      "forms/" + form.id,
      { ...form, name: "Renamed" },
      edit,
    );
    assert.equal(changed.status, 200);
    const next = await changed.json();
    assert.equal(
      (
        await call(
          "PUT",
          "forms/" + form.id,
          { ...form, name: "Stale" },
          { ...edit, "Idempotency-Key": randomUUID() },
        )
      ).status,
      412,
    );
    assert.equal(
      (
        await call(
          "PUT",
          "forms/" + form.id,
          { ...form, target: "alliance" },
          {
            "If-Match": '"' + next.revision + '"',
            "Idempotency-Key": randomUUID(),
          },
        )
      ).status,
      409,
    );
    const del = {
      "If-Match": '"' + next.revision + '"',
      "Idempotency-Key": randomUUID(),
    };
    assert.equal(
      (await call("DELETE", "forms/" + form.id, undefined, del)).status,
      200,
    );
    assert.equal(
      (await call("DELETE", "forms/" + form.id, undefined, del)).status,
      200,
    );
    assert.equal((await call("GET", "forms/" + form.id)).status, 404);
    assert.equal(
      (await call("PUT", "forms/" + form.id, form, initial, "member")).status,
      403,
    );
  } finally {
    await db.tournament.deleteMany({
      where: { key: "2026-dashboard-" + suffix },
    });
    await db.dashboardResourceRevision.deleteMany({
      where: { teamNumber: { in: [own, other] } },
    });
    await db.registeredTeam.deleteMany({
      where: { number: { in: [own, other] } },
    });
    await db.user.deleteMany({
      where: { id: { in: [actor.id, "member|" + suffix] } },
    });
    await db.team.deleteMany({ where: { number: { in: [own, other] } } });
    await db.$disconnect();
  }
});
