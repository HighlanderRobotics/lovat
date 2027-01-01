import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createApi } from "../dist/app.js";
import { createIdentityService } from "../dist/identity.js";
import { accessScope } from "../dist/auth.js";
import { createServices } from "../dist/services/index.js";

const url = new URL(
  process.env.DATABASE_URL ?? "postgresql://localhost/missing",
);
if (
  process.env.LOVAT_DB_TEST !== "1" ||
  !["127.0.0.1", "localhost"].includes(url.hostname) ||
  url.pathname !== "/lovat_test"
)
  throw new Error("Use a disposable loopback lovat_test database.");
const { createDb } = await import("@lovat/db");

test("restricted global switch preserves team-owned data, pins keys, revokes verified sessions and rejects stale requests", async (t) => {
  const db = createDb(url.href);
  const id = "switch|" + randomUUID(),
    other = "switch|" + randomUUID();
  const createdTeams = [],
    createdRegistrations = [];
  let identityId;
  const createdWorkspaces = [];
  t.after(async () => {
    if (identityId) {
      await db.appSession.deleteMany({ where: { identityId } });
      await db.appPreferences.deleteMany({ where: { identityId } });
      await db.appMembership.deleteMany({ where: { identityId } });
      await db.appIdentity.delete({ where: { id: identityId } });
    }
    for (const id of createdWorkspaces)
      await db.appWorkspace.delete({ where: { id } });
    await db.user.deleteMany({ where: { id: { in: [id, other] } } });
    await db.registeredTeam.deleteMany({
      where: { number: { in: createdRegistrations } },
    });
    await db.team.deleteMany({ where: { number: { in: createdTeams } } });
    await db.$disconnect();
  });
  for (const number of [8033, 8433]) {
    if (!(await db.team.findUnique({ where: { number } }))) {
      await db.team.create({ data: { number, name: "Synthetic " + number } });
      createdTeams.push(number);
    }
    if (!(await db.registeredTeam.findUnique({ where: { number } }))) {
      await db.registeredTeam.create({
        data: {
          number,
          code: randomUUID(),
          email: number + "@example.invalid",
          emailVerified: true,
          teamApproved: true,
        },
      });
      createdRegistrations.push(number);
    }
  }
  const rules = (number) => ({ mode: "INCLUDE", items: [number] });
  for (const [userId, number] of [
    [id, 8033],
    [other, 8433],
  ]) {
    await db.user.create({
      data: {
        id: userId,
        email: userId + "@example.invalid",
        role: "SCOUTING_LEAD",
        teamNumber: number,
        teamSourceRule: rules(number),
      },
    });
  }
  await db.teamSwitchGrant.createMany({
    data: [
      {
        userId: id,
        teamNumber: 8033,
        role: "SCOUTING_LEAD",
        teamSourceRule: rules(8033),
      },
      {
        userId: id,
        teamNumber: 8433,
        role: "ANALYST",
        teamSourceRule: rules(8433),
      },
    ],
  });
  const initial = await db.mutablePicklist.create({
    data: { name: "Existing 8033 picklist", teams: [1, 2], authorId: id },
  });
  const second = await db.mutablePicklist.create({
    data: {
      name: "8433 picklist",
      teams: [3, 4],
      authorId: other,
      sourceTeamNumber: 8433,
    },
  });
  const token = "lvt-" + randomUUID();
  const key = await db.apiKey.create({
    data: {
      name: "Original key",
      userId: id,
      keyHash: createHash("sha256").update(token).digest("hex"),
    },
  });
  const identity = await db.appIdentity.create({
    data: {
      issuer: "https://issuer.example/",
      subject: id,
      legacyUserId: id,
      displayName: "Pilot",
    },
  });
  identityId = identity.id;
  for (const number of [8033, 8433]) {
    if (
      !(await db.appWorkspace.findUnique({
        where: { legacyTeamNumber: number },
      }))
    ) {
      const ws = await db.appWorkspace.create({
        data: { legacyTeamNumber: number, name: "Synthetic " + number },
      });
      createdWorkspaces.push(ws.id);
    }
  }
  const active = await db.appWorkspace.findUniqueOrThrow({
    where: { legacyTeamNumber: 8033 },
  });
  await db.appMembership.create({
    data: {
      identityId,
      workspaceId: active.id,
      role: "admin",
      sourceIntroCompleted: true,
    },
  });
  await db.appPreferences.create({
    data: { identityId, workspaceId: active.id, season: 2026 },
  });
  const session = await db.appSession.create({
    data: {
      identityId,
      clientId: "fixture",
      bindingDigest: randomUUID(),
      digestKeyVersion: "fixture",
      installation: {},
      activeWorkspaceId: active.id,
      authenticatedAt: new Date(),
      idleExpiresAt: new Date(Date.now() + 60000),
      absoluteExpiresAt: new Date(Date.now() + 120000),
    },
  });
  const auth = createIdentityService(db, {
    issuer: "https://issuer.example/",
    audience: "fixture",
    limiter: { consume: async () => true },
    verify: async (token) => ({ sub: token }),
  });
  const analyze = async () => ({ season: 2026, teams: {} });
  const { app } = createApi({
    repository: {},
    ready: async () => true,
    analyze,
    authenticate: async (token) => accessScope((await auth(token)).user),
    services: {
      db,
      authenticate: auth,
      router: createServices({
        baseUrl: "https://fixture.invalid",
        commit: "fixture",
        analyze,
      }),
    },
  });
  async function call(path, method = "GET", body, context, authToken = id) {
    const response = await app.fetch(
      new Request("https://fixture.invalid/v1/manager/" + path, {
        method,
        headers: {
          Authorization: "Bearer " + authToken,
          ...(context ? { "X-Lovat-Team-Context": context } : {}),
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
    );
    const raw = await response.text();
    let data = raw;
    try {
      data = JSON.parse(raw);
    } catch {}
    return { status: response.status, data };
  }
  const profile = (await call("profile")).data;
  assert.equal(profile.teamContext, "8033:0");
  assert.deepEqual(
    profile.switchTeams.map((g) => g.number).sort(),
    [8033, 8433],
  );
  assert.equal(
    (await call("team-switch", "POST", { teamNumber: 8433 }, undefined, other))
      .status,
    403,
  );
  assert.equal(
    (await call("team-switch", "POST", { teamNumber: 8433 }, undefined, token))
      .status,
    403,
  );
  assert.equal((await call("mutablepicklists", "GET")).status, 409);
  const before = (
    await call("mutablepicklists", "GET", undefined, profile.teamContext)
  ).data;
  assert.ok(before.some((row) => row.uuid === initial.uuid));
  assert.ok(!before.some((row) => row.uuid === second.uuid));
  assert.equal(
    (
      await call(
        "team-switch",
        "POST",
        { teamNumber: 111 },
        profile.teamContext,
      )
    ).status,
    403,
  );
  assert.deepEqual(
    await call(
      "team-switch",
      "POST",
      { teamNumber: 8433 },
      profile.teamContext,
    ),
    { status: 200, data: { teamNumber: 8433, revision: 1 } },
  );
  assert.equal(
    (await db.appSession.findUniqueOrThrow({ where: { id: session.id } }))
      .revokedAt instanceof Date,
    true,
  );
  const mirrored = await db.appMembership.findMany({
    where: { identityId, state: "active" },
    include: { workspace: true },
  });
  assert.deepEqual(
    mirrored.map((row) => [row.workspace.legacyTeamNumber, row.role]),
    [[8433, "member"]],
  );
  assert.equal(
    (await db.apiKey.findUniqueOrThrow({ where: { uuid: key.uuid } }))
      .sourceTeamNumber,
    8033,
  );
  assert.equal(
    (
      await db.mutablePicklist.findUniqueOrThrow({
        where: { uuid: initial.uuid },
      })
    ).sourceTeamNumber,
    8033,
  );
  const moved = (await call("profile")).data;
  assert.equal(moved.teamContext, "8433:1");
  assert.equal(moved.role, "ANALYST");
  assert.equal(
    (
      await call(
        "settings/sources",
        "PUT",
        {
          teamSourceRule: rules(8033),
          tournamentSourceRule: { mode: "EXCLUDE", items: [] },
        },
        profile.teamContext,
      )
    ).status,
    409,
  );
  const after = (
    await call("mutablepicklists", "GET", undefined, moved.teamContext)
  ).data;
  assert.ok(after.some((row) => row.uuid === second.uuid));
  assert.ok(!after.some((row) => row.uuid === initial.uuid));
  assert.equal(
    (
      await call(
        "mutablepicklists/" + initial.uuid,
        "GET",
        undefined,
        moved.teamContext,
      )
    ).status,
    404,
  );
  const apiKeyProfile = (
    await call("profile", "GET", undefined, undefined, token)
  ).data;
  assert.equal(apiKeyProfile.team.team.number, 8033);
  assert.equal(apiKeyProfile.role, "SCOUTING_LEAD");
  assert.equal(
    (await call("team-switch", "POST", { teamNumber: 8033 }, moved.teamContext))
      .status,
    200,
  );
  assert.equal((await call("profile")).data.teamContext, "8033:2");
  assert.equal(
    (await call("mutablepicklists", "GET", undefined, profile.teamContext))
      .status,
    409,
    "A-B-A still rejects first session revision",
  );
  const original = await db.user.findUniqueOrThrow({ where: { id } });
  assert.equal(original.role, "SCOUTING_LEAD");
  assert.deepEqual(original.teamSourceRule, rules(8033));
});
