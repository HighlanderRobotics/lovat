import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createDb } from "@lovat/db";
import { createApi } from "../dist/app.js";
import { createServices } from "../dist/services/index.js";

const url = new URL(
  process.env.DATABASE_URL ?? "postgresql://localhost/missing",
);
if (
  process.env.LOVAT_DB_TEST !== "1" ||
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.pathname !== "/lovat_test"
)
  throw Error("Disposable loopback lovat_test required");

test("live draft CAS, partner approval, isolation and revocation", async () => {
  const db = createDb(url.href);
  const suffix = randomUUID();
  const event = "2026draft" + suffix;
  const a = 1_430_000_000 + Math.floor(Math.random() * 100000);
  const b = a + 1,
    c = a + 2,
    d = a + 3;
  const numbers = [a, b, c, d];
  const actors = new Map(
    numbers.map((number) => [
      number,
      {
        id: "draft|" + suffix + "|" + number,
        teamNumber: number,
        role: "SCOUTING_LEAD",
        team: { emailVerified: true },
      },
    ]),
  );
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
      authenticate: async (authorization) => {
        const [number, role] = authorization.slice(7).split("-");
        return {
          tokenType: role === "key" ? "apiKey" : "jwt",
          user: {
            ...actors.get(Number(number)),
            ...(role === "analyst" ? { role: "ANALYST" } : {}),
          },
        };
      },
    },
  });
  const call = (token, method, path, value, headers = {}) =>
    app.fetch(
      new Request("https://test.invalid/v1/manager/" + path, {
        method,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          ...headers,
        },
        body: value === undefined ? undefined : JSON.stringify(value),
      }),
    );
  try {
    await db.season.upsert({
      where: { year: 2026 },
      create: { year: 2026 },
      update: {},
    });
    for (const number of numbers) {
      await db.team.create({ data: { number, name: "Synthetic" } });
      await db.registeredTeam.create({
        data: {
          number,
          code: suffix + number,
          email: number + "@example.invalid",
          emailVerified: true,
        },
      });
      await db.user.create({
        data: {
          id: actors.get(number).id,
          email: number + "@example.invalid",
          teamNumber: number,
          role: "SCOUTING_LEAD",
        },
      });
    }
    await db.tournament.create({
      data: { key: event, name: "Synthetic", seasonYear: 2026 },
    });
    await db.teamTournament.createMany({
      data: [a, b, c].map((teamNumber) => ({
        teamNumber,
        tournamentKey: event,
      })),
    });
    const alliance = await db.scoutingAlliance.create({
      data: { tournamentKey: event },
    });
    await db.scoutingAllianceMember.createMany({
      data: [a, b, c].map((teamNumber) => ({
        allianceId: alliance.id,
        tournamentKey: event,
        teamNumber,
      })),
    });
    const draftPath = "workspace/live-drafts/" + event;
    const plan = {
      id: event,
      eventId: event,
      baseline: [b, c],
      actions: [{ team: b, slot: "captain", alliance: 1 }],
    };
    const initial = { "If-Match": '"new"', "Idempotency-Key": randomUUID() };
    const created = await call(a, "PUT", draftPath, plan, initial);
    assert.equal(created.status, 200, await created.clone().text());
    const saved = await created.json();
    assert.equal((await call(a, "PUT", draftPath, plan, initial)).status, 200);
    assert.equal(
      (
        await call(
          a,
          "PUT",
          draftPath,
          { ...plan, actions: [] },
          { ...initial, "Idempotency-Key": randomUUID() },
        )
      ).status,
      412,
    );
    assert.equal((await call(b, "GET", draftPath)).status, 404);
    assert.equal((await call(d, "GET", draftPath)).status, 403);
    assert.equal(
      (await call(a + "-analyst", "PUT", draftPath, plan, initial)).status,
      403,
    );
    assert.equal((await call(a + "-key", "GET", draftPath)).status, 403);
    assert.deepEqual(
      (await (await call(a + "-analyst", "GET", draftPath)).json()).value,
      plan,
    );
    assert.equal(
      (
        await call(
          a,
          "PUT",
          draftPath,
          { ...plan, baseline: [d] },
          {
            "If-Match": '"' + saved.revision + '"',
            "Idempotency-Key": randomUUID(),
          },
        )
      ).status,
      400,
    );

    const proposal = {
      id: randomUUID(),
      eventId: event,
      recipientTeam: b,
      name: "Synthetic ranks",
      teams: [c, a],
    };
    const offerPath = "picklist-merges/" + proposal.id;
    assert.equal(
      (await call(a, "PUT", offerPath, { ...proposal, recipientTeam: d }))
        .status,
      403,
    );
    const sent = await call(a, "PUT", offerPath, proposal);
    assert.equal(sent.status, 200, await sent.clone().text());
    const { revision } = await sent.json();
    const acceptPath =
      "picklist-merges/from/" + a + "/" + proposal.id + "/accept";
    const approval = { revision, teams: [a, c], name: "Merged copy" };
    const inbox = await (
      await call(b, "GET", "picklist-merges?eventId=" + event)
    ).json();
    assert.equal(inbox.proposals.length, 1);
    assert.deepEqual(inbox.proposals[0].teams, proposal.teams);
    assert.equal("recipientTeams" in inbox.proposals[0], false);
    assert.equal(
      (await (await call(c, "GET", "picklist-merges?eventId=" + event)).json())
        .proposals.length,
      0,
    );
    assert.equal((await call(c, "PUT", acceptPath, approval)).status, 404);
    assert.equal(
      (await call(b + "-analyst", "PUT", acceptPath, approval)).status,
      403,
    );
    await db.scoutingAllianceMember.delete({
      where: {
        tournamentKey_teamNumber: { tournamentKey: event, teamNumber: b },
      },
    });
    assert.equal((await call(b, "PUT", acceptPath, approval)).status, 403);
    await db.scoutingAllianceMember.create({
      data: { allianceId: alliance.id, tournamentKey: event, teamNumber: b },
    });
    const approvals = await Promise.all([
      call(b, "PUT", acceptPath, approval),
      call(b, "PUT", acceptPath, approval),
    ]);
    assert.deepEqual(
      approvals.map((response) => response.status).sort(),
      [200, 409],
    );
    const rows = await db.mutablePicklist.findMany({
      where: { tournamentKey: event },
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].sourceTeamNumber, b);
    assert.deepEqual(rows[0].teams, [a, c]);
    const senderView = await (
      await call(a, "GET", "picklist-merges?eventId=" + event)
    ).json();
    assert.deepEqual(senderView.proposals[0].teams, proposal.teams);
    assert.equal("recipientTeams" in senderView.proposals[0], false);
    assert.equal("acceptedListId" in senderView.proposals[0], false);
  } finally {
    await db.mutablePicklist.deleteMany({ where: { tournamentKey: event } });
    await db.dashboardResourceRevision.deleteMany({
      where: { teamNumber: { in: numbers } },
    });
    await db.dashboardResource.deleteMany({
      where: { teamNumber: { in: numbers } },
    });
    await db.tournament.deleteMany({ where: { key: event } });
    await db.user.deleteMany({ where: { teamNumber: { in: numbers } } });
    await db.registeredTeam.deleteMany({ where: { number: { in: numbers } } });
    await db.team.deleteMany({ where: { number: { in: numbers } } });
    await db.$disconnect();
  }
});
