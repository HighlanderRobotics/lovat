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
    d = a + 3,
    e = a + 4;
  const numbers = [a, b, c, d, e];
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
            ...(role === "analyst"
              ? {
                  role: "ANALYST",
                  id: actors.get(Number(number)).id + "-analyst",
                }
              : {}),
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
    await db.user.create({
      data: {
        id: actors.get(a).id + "-analyst",
        email: a + "-analyst@example.invalid",
        teamNumber: a,
        role: "ANALYST",
      },
    });
    await db.tournament.create({
      data: { key: event, name: "Synthetic", seasonYear: 2026 },
    });
    await db.teamTournament.createMany({
      data: [a, b, c, e].map((teamNumber) => ({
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

    const sequential = {
      ...plan,
      format: "frc-sequential",
      allianceCount: 1,
      qualificationOrder: [a, b, c],
      actions: [
        { team: a, slot: "captain", alliance: 1 },
        { team: b, slot: "first", alliance: 1 },
      ],
    };
    const draftCas = {
      "If-Match": '"' + saved.revision + '"',
      "Idempotency-Key": randomUUID(),
    };
    const corrected = await call(a, "PUT", draftPath, sequential, draftCas);
    assert.equal(corrected.status, 200, await corrected.clone().text());
    const correctedRecord = await corrected.json();
    assert.deepEqual(correctedRecord.value, sequential);
    assert.equal(
      (
        await call(
          a,
          "PUT",
          draftPath,
          { ...sequential, qualificationOrder: [a, b, c, d] },
          {
            "If-Match": '"' + correctedRecord.revision + '"',
            "Idempotency-Key": randomUUID(),
          },
        )
      ).status,
      400,
    );
    const fourTeam = {
      ...sequential,
      qualificationOrder: [a, b, c, e],
      fourTeamAlliances: true,
      actions: [
        ...sequential.actions,
        { team: c, slot: "second", alliance: 1 },
        { team: e, slot: "third", alliance: 1 },
      ],
    };
    const fourSaved = await call(a, "PUT", draftPath, fourTeam, {
      "If-Match": '"' + correctedRecord.revision + '"',
      "Idempotency-Key": randomUUID(),
    });
    assert.equal(fourSaved.status, 200, await fourSaved.clone().text());
    assert.deepEqual(
      (await (await call(a, "GET", draftPath)).json()).value,
      fourTeam,
    );
    // A separate event/list workspace is discoverable only by the owning
    // team, and note locks are honored by every conditional update.
    const listId = randomUUID(),
      noteId = randomUUID(),
      clientId = randomUUID(),
      otherClient = randomUUID();
    const list = {
      id: event + ":" + listId,
      eventId: event,
      listId,
      name: "First pick",
      mode: "manual",
      teams: [a, b, c],
      columns: ["rank"],
      noteColumns: [{ id: noteId, name: "Notes" }],
      notes: {},
      pinned: [],
      assessments: {},
      criteria: [],
      layouts: [],
      leases: {},
      clientId,
      change: "edit",
    };
    const workspace =
      "workspace/picklist-workspaces/" + encodeURIComponent(list.id);
    const cas = (revision) => ({
      "If-Match": '"' + revision + '"',
      "Idempotency-Key": randomUUID(),
    });
    const initialWorkspace = await call(a, "PUT", workspace, list, cas("new"));
    assert.equal(
      initialWorkspace.status,
      200,
      await initialWorkspace.clone().text(),
    );
    const initialRecord = await initialWorkspace.json();
    const library = await (
      await call(a, "GET", "workspace/picklist-workspaces?eventId=" + event)
    ).json();
    assert.equal(library.items.length, 1);
    assert.equal((await call(b, "GET", workspace)).status, 404);
    assert.equal((await call(d, "GET", workspace)).status, 403);
    assert.equal((await call(a + "-key", "GET", workspace)).status, 403);
    assert.equal((await call(a + "-analyst", "GET", workspace)).status, 200);
    assert.equal(
      (
        await call(
          a + "-analyst",
          "PUT",
          workspace,
          list,
          cas(initialRecord.revision),
        )
      ).status,
      403,
    );
    const cell = b + ":" + noteId;
    const acquire = {
      ...list,
      change: "lease",
      leases: {
        [cell]: {
          clientId,
          actor: "",
          editor: "not trusted",
          expiresAt: Date.now() + 120000,
        },
      },
    };
    const first = await call(
      a,
      "PUT",
      workspace,
      acquire,
      cas(initialRecord.revision),
    );
    assert.equal(first.status, 200, await first.clone().text());
    const grant = await first.json();
    assert.notEqual(grant.value.leases[cell].editor, "not trusted");
    assert.equal(
      (
        await call(
          a,
          "PUT",
          workspace,
          {
            ...grant.value,
            clientId: otherClient,
            change: "edit",
            notes: { [cell]: "racing edit" },
          },
          cas(grant.revision),
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await call(
          a,
          "PUT",
          workspace,
          {
            ...grant.value,
            clientId: otherClient,
            change: "lease",
            leases: {},
          },
          cas(grant.revision),
        )
      ).status,
      409,
    );
    const save = {
      ...grant.value,
      notes: { [cell]: "Recommended second pick" },
      teams: [c, a, b],
      change: "edit",
      leases: {},
    };
    const committed = await call(
      a,
      "PUT",
      workspace,
      save,
      cas(grant.revision),
    );
    assert.equal(committed.status, 200, await committed.clone().text());
    const final = await committed.json();
    assert.equal(
      (await call(a, "PUT", workspace, save, cas(grant.revision))).status,
      412,
    );
    const hist = await (await call(a, "GET", workspace + "/history")).json();
    assert.equal(hist.items.length, 2);
    assert.equal((await call(b, "GET", workspace + "/history")).status, 404);
    const historic = await (
      await call(a, "GET", workspace + "/history/" + initialRecord.revision)
    ).json();
    assert.deepEqual(historic.teams, [a, b, c]);
    const restored = await call(
      a,
      "PUT",
      workspace,
      {
        ...historic,
        change: "restore",
        restoreRevision: initialRecord.revision,
      },
      cas(final.revision),
    );
    assert.equal(restored.status, 200, await restored.clone().text());
    const restoredRecord = await restored.json();
    assert.deepEqual(restoredRecord.value.notes, {});
    const member = actors.get(a).id + "-analyst";
    const restricted = await call(
      a,
      "PUT",
      workspace,
      {
        ...restoredRecord.value,
        permissions: {
          leads: "none",
          members: "none",
          users: [{ id: member, access: "edit" }],
        },
      },
      cas(restoredRecord.revision),
    );
    assert.equal(restricted.status, 200, await restricted.clone().text());
    const restrictedRecord = await restricted.json();
    const memberRead = await call(a + "-analyst", "GET", workspace);
    assert.equal(memberRead.status, 200);
    const memberRecord = await memberRead.json();
    assert.equal(memberRecord.access, "edit");
    assert.equal(memberRecord.canShare, false);
    const memberSave = await call(
      a + "-analyst",
      "PUT",
      workspace,
      { ...memberRecord.value, name: "Edited by a member" },
      cas(memberRecord.revision),
    );
    assert.equal(memberSave.status, 200, await memberSave.clone().text());
    const editedRecord = await memberSave.json();
    assert.equal(
      (
        await call(
          a + "-analyst",
          "PUT",
          workspace,
          {
            ...editedRecord.value,
            permissions: { leads: "edit", members: "edit", users: [] },
          },
          cas(editedRecord.revision),
        )
      ).status,
      403,
    );
    const revoked = await call(
      a,
      "PUT",
      workspace,
      {
        ...editedRecord.value,
        permissions: { leads: "none", members: "none", users: [] },
      },
      cas(editedRecord.revision),
    );
    assert.equal(revoked.status, 200, await revoked.clone().text());
    const revokedRecord = await revoked.json();
    assert.equal((await call(a + "-analyst", "GET", workspace)).status, 404);
    assert.equal(
      (await call(a + "-analyst", "GET", workspace + "/history")).status,
      404,
    );
    assert.equal(
      (
        await call(
          a + "-analyst",
          "GET",
          workspace + "/history/" + initialRecord.revision,
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await (
          await call(
            a + "-analyst",
            "GET",
            "workspace/picklist-workspaces?eventId=" + event,
          )
        ).json()
      ).items.length,
      0,
    );
    assert.equal(
      (
        await call(
          a + "-analyst",
          "PUT",
          workspace,
          editedRecord.value,
          cas(revokedRecord.revision),
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await call(
          a,
          "DELETE",
          workspace,
          undefined,
          cas(revokedRecord.revision),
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
