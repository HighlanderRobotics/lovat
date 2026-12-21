import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDb } from "@lovat/db";
import { createApi } from "../dist/app.js";
import { createServices } from "../dist/services/index.js";
import { collectionSchedule } from "../dist/services/collection.js";
import { scoutingAlliance } from "../dist/v2/modules/scouting/alliances/service.js";

const url = new URL(
  process.env.DATABASE_URL ?? "postgresql://localhost/missing",
);
if (
  process.env.LOVAT_DB_TEST !== "1" ||
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.pathname !== "/lovat_test"
) {
  throw Error("Disposable loopback lovat_test required");
}

test("scouting alliances isolate discovery, memberships, six-station schedules and reports", async () => {
  const db = createDb(url.href);
  const suffix = randomUUID();
  const base = 1_420_000_000 + Math.floor(Math.random() * 100000);
  const numbers = Array.from({ length: 7 }, (_, i) => base + i);
  const [a, b, c, d, e, f, outsider] = numbers;
  const event = "2026alliance" + suffix;
  const other = "2026other" + suffix;
  const actors = new Map(
    numbers.map((number) => [
      number,
      {
        id: "alliance|" + suffix + "|" + number,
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
        const [number, restriction] = authorization.slice(7).split("-");
        return {
          tokenType: restriction === "key" ? "apiKey" : "jwt",
          user: {
            ...actors.get(Number(number)),
            ...(restriction === "analyst" && { role: "ANALYST" }),
          },
        };
      },
    },
  });
  const call = (number, action, eventKey = event, key = randomUUID()) =>
    app.fetch(
      new Request(
        "https://test.invalid/v1/manager/scoutingalliance?tournamentKey=" +
          eventKey,
        {
          method: action ? "POST" : "GET",
          headers: {
            Authorization: "Bearer " + number,
            "Content-Type": "application/json",
            "Idempotency-Key": key,
          },
          body: action && JSON.stringify(action),
        },
      ),
    );
  async function state(response) {
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(body.meta.schemaVersion, 2);
    return body.data;
  }
  try {
    await db.season.upsert({
      where: { year: 2026 },
      create: { year: 2026 },
      update: {},
    });
    for (const number of numbers) {
      await db.team.create({ data: { number, name: "Synthetic " + number } });
      await db.registeredTeam.create({
        data: {
          number,
          code: suffix + number,
          email: number + "@example.invalid",
          emailVerified: true,
          teamApproved: number !== f,
        },
      });
      await db.user.create({
        data: {
          id: actors.get(number).id,
          teamNumber: number,
          role: "SCOUTING_LEAD",
          email: number + "@example.invalid",
        },
      });
    }
    await db.tournament.createMany({
      data: [event, other].map((key) => ({
        key,
        name: "Synthetic alliance event",
        seasonYear: 2026,
      })),
    });
    await db.teamTournament.createMany({
      data: [
        ...numbers
          .slice(0, 6)
          .map((teamNumber) => ({ tournamentKey: event, teamNumber })),
        ...[a, c, outsider].map((teamNumber) => ({
          tournamentKey: other,
          teamNumber,
        })),
      ],
    });
    const strict = {
      action: "availability",
      looking: true,
      note: "  Three stations  ",
      contact: "  team@example.invalid  ",
    };
    assert.equal((await call(a + "-key")).status, 403);
    assert.equal((await call(a + "-analyst")).status, 403);
    assert.equal((await call(outsider)).status, 403);
    assert.equal((await call(f)).status, 403);
    assert.equal((await call(a, { ...strict, teamNumber: b })).status, 400);
    assert.deepEqual((await state(await call(a, strict))).availability, {
      looking: true,
      note: "Three stations",
      contact: "team@example.invalid",
    });
    assert.deepEqual((await state(await call(b))).teams, [
      {
        teamNumber: a,
        name: "Synthetic " + a,
        looking: true,
        note: "Three stations",
        contact: null,
        allianceId: null,
      },
    ]);
    const created = await state(await call(a, { action: "create" }));
    const { id: allianceId } = created.alliance;
    assert.equal(
      (await state(await call(a, { action: "create" }))).alliance.id,
      allianceId,
    );
    await state(await call(a, { ...strict, looking: false }));
    assert.equal((await state(await call(b))).teams[0].allianceId, allianceId);
    assert.equal((await state(await call(b))).teams[0].note, null);
    assert.equal(
      (await call(a, { action: "invite", teamNumber: f })).status,
      404,
    );
    assert.equal(
      (await call(a, { action: "invite", teamNumber: outsider })).status,
      404,
    );
    assert.equal(
      (await call(outsider, { action: "request", allianceId }, other)).status,
      404,
    );
    const ask = (await state(await call(b, { action: "request", allianceId })))
      .pending[0];
    assert.equal(ask.direction, "outgoing");
    assert.equal(ask.teamNumber, a);
    assert.equal(
      (await call(b, { action: "accept", pendingId: ask.id })).status,
      403,
    );
    assert.equal(
      (await call(d, { action: "accept", pendingId: ask.id })).status,
      404,
    );
    const acceptKey = randomUUID();
    const accept = { action: "accept", pendingId: ask.id };
    assert.deepEqual(
      (await state(await call(a, accept, event, acceptKey))).alliance.members,
      [a, b],
    );
    assert.equal(
      (await state(await call(b))).teams.find((row) => row.teamNumber === a)
        .contact,
      "team@example.invalid",
    );
    const askC = (await state(await call(c, { action: "request", allianceId })))
      .pending[0];
    await state(await call(b, { action: "accept", pendingId: askC.id }));
    assert.deepEqual((await state(await call(c))).alliance.members, [a, b, c]);
    await state(await call(c, { action: "leave" }));
    const invitation = (
      await state(await call(a, { action: "invite", teamNumber: d }))
    ).pending[0];
    assert.equal(invitation.direction, "outgoing");
    assert.equal(
      (await call(a, { action: "accept", pendingId: invitation.id })).status,
      403,
    );
    await state(await call(d, { action: "decline", pendingId: invitation.id }));
    assert.equal((await state(await call(a))).pending.length, 0);

    const key = event + "_qm1";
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
      data: numbers.slice(0, 6).map((teamNumber, i) => ({
        key: key + "_" + i,
        tournamentKey: event,
        matchKey: key,
        teamNumber,
        matchNumber: 1,
        matchType: "QUALIFICATION",
        alliance: i < 3 ? "RED" : "BLUE",
        station: (i % 3) + 1,
      })),
    });
    const scouts = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        db.scouter.create({
          data: {
            name: "Synthetic Scout " + i,
            sourceTeamNumber: i < 3 ? a : b,
          },
        }),
      ),
    );
    const connections = (offset) =>
      Object.fromEntries(
        scouts
          .slice(offset, offset + 3)
          .map((scouter, i) => [
            "team" + (offset + i + 1),
            { connect: { uuid: scouter.uuid } },
          ]),
      );
    for (const [number, offset] of [
      [a, 0],
      [b, 3],
    ]) {
      await db.scouterScheduleShift.create({
        data: {
          sourceTeamNumber: number,
          tournamentKey: event,
          startMatchOrdinalNumber: 1,
          endMatchOrdinalNumber: 1,
          ...connections(offset),
        },
      });
    }
    async function ownCollectionSchedule() {
      const { data } = await collectionSchedule({
        db,
        params: { tournament: event },
        collectionTeam: a,
      });
      assert.equal(data.length, 1);
      assert.deepEqual(
        Object.keys(data[0].scouters).sort(),
        scouts
          .slice(0, 3)
          .map((scouter) => scouter.uuid)
          .sort(),
      );
    }
    await ownCollectionSchedule();
    async function report(index, training) {
      await db.gameReport.create({
        data: {
          uuid: randomUUID(),
          scouterUuid: scouts[index].uuid,
          teamMatchKey: key + "_" + index,
          seasonYear: 2026,
          gameId: "synthetic",
          gameVersion: 1,
          reportVersion: 1,
          startTime: new Date(),
          endTime: new Date(),
          data: {},
          training,
        },
      });
    }
    await report(3, false);
    await report(3, false);
    await report(4, true);
    const snapshot = await state(await call(a));
    assert.deepEqual(
      snapshot.partnerShifts.map((shift) => [
        shift.teamNumber,
        shift.startOrdinal,
        shift.endOrdinal,
        shift.slots.B1,
      ]),
      [[b, 1, 1, ["Synthetic Scout 3"]]],
    );
    assert.deepEqual(snapshot.coverage, [
      {
        ordinal: 1,
        stations: { R1: [], R2: [], R3: [], B1: [b], B2: [], B3: [] },
      },
    ]);
    assert.deepEqual((await state(await call(e))).partnerShifts, []);
    await state(await call(b, { action: "leave" }));
    const retry = await call(a, accept, event, acceptKey);
    assert.equal(retry.headers.get("idempotency-replayed"), "true");
    const current = await state(retry);
    assert.deepEqual(current.alliance.members, [a]);
    assert.deepEqual(current.partnerShifts, []);
    assert.deepEqual(current.coverage, []);
    assert.equal(
      await db.gameReport.count({ where: { teamMatchKey: key + "_3" } }),
      2,
    );
    await ownCollectionSchedule();

    const confirmedAlias = "12345678-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    await db.appResourceMapping.create({
      data: { id: confirmedAlias, legacyKey: other, kind: "event" },
    });
    assert.equal(
      (await scoutingAlliance(db, confirmedAlias, a, async () => {})).data
        .alliance,
      null,
    );

    const [left, right] = await Promise.all([
      call(a, { action: "create" }, other).then(state),
      call(outsider, { action: "create" }, other).then(state),
    ]);
    assert.notEqual(left.alliance.id, right.alliance.id);
    const invites = await Promise.all([
      call(a, { action: "invite", teamNumber: c }, other).then(state),
      call(outsider, { action: "invite", teamNumber: c }, other).then(state),
    ]);
    const statuses = await Promise.all(
      invites.map((row) =>
        call(c, { action: "accept", pendingId: row.pending[0].id }, other).then(
          (res) => res.status,
        ),
      ),
    );
    assert.deepEqual(statuses.sort(), [200, 404]);
    assert.equal(
      await db.scoutingAllianceMember.count({
        where: { tournamentKey: other, teamNumber: c },
      }),
      1,
    );
    await state(await call(a, { action: "leave" }));
    assert.equal(
      await db.scoutingAlliance.count({ where: { id: allianceId } }),
      0,
    );
  } finally {
    await db.appReceipt.deleteMany({
      where: { principalId: { in: [...actors.values()].map((row) => row.id) } },
    });
    await db.appResourceMapping.deleteMany({
      where: { legacyKey: other, kind: "event" },
    });
    await db.tournament.deleteMany({ where: { key: { in: [event, other] } } });
    await db.team.deleteMany({ where: { number: { in: numbers } } });
    await db.$disconnect();
  }
});
