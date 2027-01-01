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
  url.pathname !== "/lovat_test"
)
  throw Error("Disposable loopback lovat_test required");
const { createDb } = await import("@lovat/db");
const db = createDb(url.href);
test("report review is source scoped, lead only, idempotent and immutable", async () => {
  const suffix = randomUUID(),
    owner = 1200000000 + Math.floor(Math.random() * 100000),
    partner = owner + 1,
    event = "2026review" + suffix,
    reportId = randomUUID(),
    otherReport = randomUUID(),
    captureEvent = randomUUID(),
    otherEvent = randomUUID();
  const lead = "review|" + suffix,
    member = "member|" + suffix,
    foreign = "foreign|" + suffix,
    actors = { lead, member, foreign, key: lead };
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
      authenticate: async (token) => {
        const id = actors[token.split(" ")[1]];
        const user = await db.user.findUniqueOrThrow({
          where: { id },
          include: { team: { select: { emailVerified: true } } },
        });
        return { user, tokenType: token === "Bearer key" ? "apiKey" : "jwt" };
      },
    },
  });
  const call = (
    method = "GET",
    body,
    revision,
    key = randomUUID(),
    actor = "lead",
    report = reportId,
  ) =>
    app.fetch(
      new Request(
        "https://test.invalid/v1/manager/scoutreports/" + report + "/review",
        {
          method,
          headers: {
            Authorization: "Bearer " + actor,
            "Content-Type": "application/json",
            ...(revision ? { "If-Match": JSON.stringify(revision) } : {}),
            "Idempotency-Key": key,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        },
      ),
    );
  const instant = new Date("2026-03-01T00:00:00.000Z");
  const rawRecord = (uuid, scouterUuid, eventUuid) => ({
    uuid,
    scouterUuid,
    teamMatchKey: event + "_qm1_0",
    startTime: instant,
    submittedAt: instant,
    notes: "Captured_note",
    robotBrokeDescription: null,
    robotRoles: ["SCORING"],
    driverAbility: 3,
    accuracy: 4,
    beached: "NEITHER",
    defenseEffectiveness: 1,
    feederTypes: [],
    intakeType: "GROUND",
    fieldTraversal: "BOTH",
    scoresWhileMoving: false,
    disrupts: false,
    endgameClimb: "NOT_ATTEMPTED",
    autoClimb: "NOT_ATTEMPTED",
    events: {
      create: [
        {
          eventUuid,
          time: 11.5,
          action: "STOP_SCORING",
          position: "HUB",
          points: 9,
          quantity: 9,
        },
      ],
    },
  });
  try {
    await db.season.upsert({
      where: { year: 2026 },
      create: { year: 2026 },
      update: {},
    });
    for (const n of [owner, partner]) {
      await db.team.create({ data: { number: n, name: "Synthetic review" } });
      await db.registeredTeam.create({
        data: {
          number: n,
          code: suffix + n,
          email: n + "@example.invalid",
          emailVerified: true,
        },
      });
    }
    for (const [id, n, role] of [
      [lead, owner, "SCOUTING_LEAD"],
      [member, owner, "ANALYST"],
      [foreign, partner, "SCOUTING_LEAD"],
    ])
      await db.user.create({
        data: {
          id,
          username: "Reviewer",
          email: id + "@example.invalid",
          teamNumber: n,
          role,
        },
      });
    await db.tournament.create({
      data: { key: event, name: "Synthetic Review", seasonYear: 2026 },
    });
    await db.teamMatchData.create({
      data: {
        key: event + "_qm1_0",
        tournamentKey: event,
        teamNumber: partner,
        matchType: "QUALIFICATION",
        matchNumber: 1,
      },
    });
    const scout = await db.scouter.create({
      data: { sourceTeamNumber: owner, name: "Scout" },
    });
    const partnerScout = await db.scouter.create({
      data: { sourceTeamNumber: partner, name: "Partner" },
    });
    await db.scoutReport.create({
      data: rawRecord(reportId, scout.uuid, captureEvent),
    });
    await db.scoutReport.create({
      data: rawRecord(otherReport, partnerScout.uuid, otherEvent),
    });
    const before = await db.scoutReport.findUnique({
      where: { uuid: reportId },
      include: { events: true },
    });
    const first = await call();
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("cache-control"), "no-store");
    const initial = await first.json();
    assert.equal(initial.revision, "new");
    assert.equal(initial.raw.notes, "Captured_note");
    assert.equal(
      (await call("GET", undefined, undefined, randomUUID(), "member")).status,
      403,
    );
    assert.equal(
      (await call("GET", undefined, undefined, randomUUID(), "key")).status,
      403,
    );
    assert.equal(
      (await call("GET", undefined, undefined, randomUUID(), "foreign")).status,
      404,
    );
    assert.equal(
      (
        await call(
          "PUT",
          { field: "notes", value: "x", reason: "reason" },
          "new",
          randomUUID(),
          "foreign",
        )
      ).status,
      404,
    );
    assert.equal(
      (await call("PUT", { field: "notes", value: "x", reason: "  " }, "new"))
        .status,
      400,
    );
    assert.equal(
      (
        await call(
          "PUT",
          {
            field: "eventQuantity",
            eventId: otherEvent,
            value: 8,
            reason: "review",
          },
          "new",
        )
      ).status,
      404,
    );
    const key = randomUUID(),
      command = {
        field: "eventQuantity",
        eventId: captureEvent,
        value: 12,
        reason: "Independent replay",
        evidence: "Second observer",
      };
    const saved = await call("PUT", command, "new", key);
    assert.equal(saved.status, 200);
    const receipt = await saved.json();
    assert.equal(receipt.entry.originalValue, 9);
    assert.equal(receipt.entry.value, 12);
    assert.equal(receipt.entry.reviewer, "Reviewer");
    assert.deepEqual(
      await (await call("PUT", command, "new", key)).json(),
      receipt,
    );
    assert.equal(
      (await call("PUT", { ...command, value: 13 }, "new", key)).status,
      409,
    );
    assert.equal(
      (
        await call(
          "PUT",
          { field: "notes", value: "stale", reason: "review" },
          "new",
        )
      ).status,
      412,
    );
    const note = await call(
      "PUT",
      { field: "notes", value: "Corrected note", reason: "replay" },
      receipt.revision,
    );
    assert.equal(note.status, 200);
    const after = await (await call()).json();
    assert.equal(after.history.length, 2);
    assert.ok(
      after.history.some(
        (x) => x.field === "notes" && x.originalValue === "Captured_note",
      ),
    );
    assert.equal(after.raw.notes, "Captured_note");
    assert.deepEqual(
      await db.scoutReport.findUnique({
        where: { uuid: reportId },
        include: { events: true },
      }),
      before,
    );
    assert.equal(
      await db.dashboardResourceRevision.count({
        where: {
          teamNumber: owner,
          kind: "report-review",
          resourceId: reportId,
        },
      }),
      2,
    );
    await db.user.update({
      where: { id: lead },
      data: { tournamentSourceRule: { mode: "INCLUDE", items: [] } },
    });
    assert.equal((await call()).status, 404);
    assert.equal((await call("PUT", command, "new", key)).status, 404);
    await db.user.update({
      where: { id: lead },
      data: {
        tournamentSourceRule: { mode: "EXCLUDE", items: [] },
        teamSourceRule: { mode: "INCLUDE", items: [partner] },
      },
    });
    assert.equal((await call()).status, 404);
  } finally {
    await db.dashboardResourceRevision.deleteMany({
      where: { teamNumber: owner },
    });
    await db.tournament.deleteMany({ where: { key: event } });
    await db.user.deleteMany({
      where: { id: { in: [lead, member, foreign] } },
    });
    await db.registeredTeam.deleteMany({
      where: { number: { in: [owner, partner] } },
    });
    await db.team.deleteMany({ where: { number: { in: [owner, partner] } } });
  }
});
