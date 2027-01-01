import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createDb, participantResolver, ensureEventRobot } from "@lovat/db";
import { createRepository } from "../dist/repository.js";
import { ServiceRouter } from "../dist/http/router.js";
import { registerCollection } from "../dist/services/collection.js";
import { randomUUID } from "node:crypto";

const enabled = process.env.LOVAT_DB_TEST === "1";
const number = 1_500_000 + Math.floor(Math.random() * 100_000);
const events = ["b", "c", "regular", "unsuffixed"].map(
  (variant) => "2026robot" + variant + randomUUID().slice(0, 8),
);
let db, scout;
const builds = [];
const reportIds = [];
before(async () => {
  if (!enabled) return;
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(["127.0.0.1", "localhost"].includes(url.hostname));
  assert.equal(url.pathname, "/lovat_test");
  db = createDb(url.href);
  await db.season.upsert({
    where: { year: 2026 },
    create: { year: 2026 },
    update: {},
  });
  await db.team.create({ data: { number, name: "Official numeric team" } });
  await db.registeredTeam.create({
    data: { number, code: randomUUID(), email: "fixture@example.invalid" },
  });
  scout = await db.scouter.create({
    data: { sourceTeamNumber: number, name: "Fixture Scout" },
  });
  for (const [index, event] of events.entries()) {
    await db.tournament.create({
      data: {
        key: event,
        name: event,
        seasonYear: 2026,
        eventType: index === 3 ? 99 : null,
      },
    });
    const alias =
      index < 2
        ? participantResolver({
            ["frc" + number]: "frc8033" + ["B", "C"][index],
          })("frc" + number).alias
        : null;
    const build = await db.$transaction((tx) =>
      ensureEventRobot(tx, event, number, alias),
    );
    builds.push(build);
    const key = event + "_qm1_0";
    await db.teamMatchData.create({
      data: {
        key,
        tournamentKey: event,
        teamNumber: number,
        matchNumber: 1,
        matchType: "QUALIFICATION",
        externalParticipantKey: alias?.providerParticipantKey ?? "frc" + number,
        robotBuildId: build?.id ?? null,
      },
    });
    const report = await db.scoutReport.create({
      data: {
        teamMatchKey: key,
        scouterUuid: scout.uuid,
        startTime: new Date(),
        notes: "fixture",
        robotRoles: [],
        driverAbility: 0,
        beached: "NEITHER",
        defenseEffectiveness: 0,
        feederTypes: [],
        intakeType: "NEITHER",
        fieldTraversal: "NONE",
        scoresWhileMoving: false,
        disrupts: false,
        endgameClimb: "NOT_ATTEMPTED",
        autoClimb: "NOT_ATTEMPTED",
      },
    });
    reportIds.push(report.uuid);
  }
});
after(async () => {
  if (!db) return;
  try {
    await db.tournament.deleteMany({ where: { key: { in: events } } });
    await db.registeredTeam.deleteMany({ where: { number } });
    await db.team.deleteMany({ where: { number } });
  } finally {
    await db.$disconnect();
  }
});
test(
  "event remap identities and reports remain distinct for reused numbers",
  { skip: !enabled },
  async () => {
    const router = new ServiceRouter();
    registerCollection(router);
    const readSchedule = router.endpoints.find(
      (route) => route.path === "/v1/manager/matchschedule/:tournament",
    );
    const schedule = await readSchedule.handle({
      db,
      params: { tournament: events[0] },
      collectionTeam: number,
    });
    assert.equal(schedule.matches[0].teams[0].number, number);
    assert.equal(schedule.matches[0].teams[0].displayNumber, "8033B");
    assert.equal(schedule.matches[0].teams[0].robotBuildId, builds[0].id);
    assert.notEqual(builds[0].id, builds[1].id);
    assert.equal(builds[0].displayName, "8033B");
    assert.equal(builds[1].displayName, "8033C");
    const request = {
      teams: [number],
      season: 2026,
      metrics: ["driverAbility"],
      timeline: false,
    };
    const repository = createRepository(db);
    const scope = {
      userId: "fixture",
      teamNumber: number,
      role: "SCOUTING_LEAD",
      sources: {
        teams: { mode: "INCLUDE", items: [number] },
        tournaments: { mode: "EXCLUDE", items: [] },
      },
    };
    const requires = new Set(["driverAbility"]);
    const broad = await repository.loadReports(scope, request, requires);
    assert.deepEqual(
      broad.map((r) => r.uuid),
      [reportIds[2]],
    );
    for (const [index, event] of events.entries()) {
      const exact = await repository.loadReports(
        {
          ...scope,
          sources: {
            ...scope.sources,
            tournaments: { mode: "INCLUDE", items: [event] },
          },
        },
        request,
        requires,
      );
      assert.deepEqual(
        exact.map((r) => r.uuid),
        [reportIds[index]],
      );
    }
    await assert.rejects(
      db.teamMatchData.update({
        where: { key: events[0] + "_qm1_0" },
        data: { robotBuildId: builds[1].id },
      }),
    );
    await assert.rejects(
      db.$transaction((tx) =>
        ensureEventRobot(
          tx,
          events[0],
          number,
          participantResolver({ ["frc" + number]: "frc8033C" })("frc" + number)
            .alias,
        ),
      ),
      /reconciliation/,
    );
    assert.equal(
      (await db.team.findUnique({ where: { number } })).name,
      "Official numeric team",
    );
  },
);
