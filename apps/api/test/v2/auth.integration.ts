import { createAnalysisService } from "../../src/analysis.js";
import { createRepository } from "../../src/repository.js";
import {
  createRedisMetricStore,
  guardMetricStore,
} from "../../src/metric-cache-redis.js";
import type { MetricCacheObservation } from "../../src/metric-cache.js";
import { test, expect } from "bun:test";
import { createDb } from "@lovat/db";
import { Redis } from "ioredis";
import { SignJWT, generateKeyPair, exportJWK, createLocalJWKSet } from "jose";
import { createApp } from "../../src/v2/app.ts";
import { createTokens } from "../../src/v2/platform/tokens.ts";
import { digest } from "../../src/v2/platform/crypto.ts";
import { Authorizer } from "../../src/v2/platform/authorization.ts";
import { AuthService } from "../../src/v2/modules/auth/service.ts";
import { PreferencesService } from "../../src/v2/modules/preferences/service.ts";
import { SessionList } from "../../src/v2/modules/auth/sessions.ts";
import { RateLimit } from "../../src/v2/platform/rate-limit.ts";
import { ProjectionCache } from "../../src/v2/platform/projection-cache.ts";
import { createApi } from "../../src/app.ts";
import { collectionSchedule } from "../../src/services/collection.ts";
import type { Context } from "../../src/http/router.ts";
import { startApi } from "../../src/runtime.ts";

const url = new URL(
  process.env.DATABASE_URL ?? "postgresql://localhost/missing",
);
if (
  process.env.LOVAT_DB_TEST !== "1" ||
  !["127.0.0.1", "localhost"].includes(url.hostname) ||
  url.pathname !== "/lovat_test"
)
  throw new Error("Use LOVAT_DB_TEST=1 and a loopback lovat_test database");
const redisUrl = new URL(process.env.REDIS_URL ?? "redis://127.0.0.1:6379");
if (!["127.0.0.1", "localhost"].includes(redisUrl.hostname))
  throw new Error("Use loopback Redis");

test("real HTTP/PG/Redis: challenge replay, source preferences, concurrent edits, isolation and revocation", async () => {
  let queries = 0;
  let forbidSQL = false;
  const raw = createDb(url.href, {
    maxConnections: 4,
    statementTimeoutMs: 1500,
  });
  const db = raw.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          if (forbidSQL) throw new Error("Warm request attempted SQL");
          queries++;
          return query(args);
        },
      },
      async $queryRaw({ args, query }) {
        if (forbidSQL) throw new Error("Warm request attempted raw SQL");
        return query(args);
      },
      async $executeRaw({ args, query }) {
        if (forbidSQL) throw new Error("Warm request attempted raw SQL");
        return query(args);
      },
    },
  }) as unknown as typeof raw;
  const redis = new Redis(redisUrl.href, { maxRetriesPerRequest: 0 });
  const namespace = `lovat:spec-test:${crypto.randomUUID()}`;
  const suffix = crypto.randomUUID();
  const eventKey = "2026-v2-contract-" + suffix;
  const subjects = [
    `auth0|${suffix}-one`,
    `auth0|${suffix}-two`,
    `auth0|${suffix}-new`,
    `google-oauth2|${suffix}-collision`,
  ];
  const teamNumbers = [
    1900000000 + Math.floor(Math.random() * 100000),
    1900100000 + Math.floor(Math.random() * 100000),
  ];
  const extraTeams = Array.from(
    { length: 4 },
    (_, index) => teamNumbers[1] + 100000 + index,
  );
  const pair = await generateKeyPair("RS256");
  const jwk = await exportJWK(pair.publicKey);
  const issuer = "https://identity.example.invalid/";
  const clientId = "native-test";
  const tokens = createTokens({
    issuer,
    audience: "https://api.lovat.app",
    clients: [clientId],
    key: createLocalJWKSet({ keys: [{ ...jwk, kid: "test", alg: "RS256" }] }),
  });
  const bindingKey = "x".repeat(43);
  const authz = new Authorizer(db, redis, {
    namespace,
    bindingKeys: { v1: bindingKey },
  });
  const auth = new AuthService(db, authz, tokens, {
    clients: [clientId],
    bindingKeyVersion: "v1",
    bindingKey,
    initialSeason: 2026,
  });
  const metricPrefix = namespace + ":";
  const metricRevisions = async (teams: readonly number[]) => {
    const revisions = await db.analysisRevision.findMany({
      where: { teamNumber: { in: [...teams] } },
    });
    const byTeam = new Map(
      revisions.map((row) => [row.teamNumber, String(row.revision)]),
    );
    return teams.map((team) => byTeam.get(team) ?? "0");
  };
  const guardedMetrics = guardMetricStore(
    createRedisMetricStore(
      (script, keys, args) => redis.eval(script, keys.length, ...keys, ...args),
      metricPrefix,
      true,
    ),
    metricRevisions,
  );
  const metricCacheEvents: MetricCacheObservation[] = [];
  const runtime = createApp({
    db,
    analyze: createAnalysisService(
      createRepository(db),
      guardedMetrics,
      undefined,
      (event) => metricCacheEvents.push(event),
    ),
    tokens,
    authorizer: authz,
    auth,
    preferences: new PreferencesService(authz),
    sessions: new SessionList(db, redis, namespace, bindingKey),
    rateLimit: new RateLimit(redis, namespace),
    projectionCache: new ProjectionCache(redis, namespace),
    origins: ["https://dashboard.example.invalid"],
    revisionKey: bindingKey,
    contactRecipient: "support@example.invalid",
    ready: () => true,
  });
  const combined = startApi(
    createApi({
      authenticate: async () => {
        throw new Error("Unexpected legacy auth");
      },
      repository: { loadReports: async () => [] },
      ready: async () => true,
    }),
    { hostname: "127.0.0.1", port: 0, v2: runtime },
  );
  const base = combined.url;
  const sign = (
    subject: string,
    audience: string,
    claims: Record<string, unknown>,
  ) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .setIssuer(issuer)
      .setAudience(audience)
      .setSubject(subject)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(pair.privateKey);
  const call = async (
    path: string,
    method = "GET",
    body?: unknown,
    extra: Record<string, string> = {},
  ) => {
    const response = await fetch(`${base}/v2/app${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...extra,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      response,
      body:
        response.status === 304 || response.status === 204
          ? null
          : ((await response.json()) as any),
    };
  };
  const sessions: {
    headers: Record<string, string>;
    sessionId: string;
    registration: any;
    key: string;
  }[] = [];
  const challengeIds: string[] = [];
  const registrationKeys: string[] = [];
  try {
    for (let index = 0; index < 2; index++) {
      await db.team.create({
        data: {
          number: teamNumbers[index],
          name: "Synthetic specification test",
        },
      });
      await db.registeredTeam.create({
        data: {
          number: teamNumbers[index],
          code: suffix.replaceAll("-", "") + index,
          email: `${suffix}-${index}@example.invalid`,
          emailVerified: true,
          teamApproved: true,
        },
      });
      await db.user.create({
        data: {
          id: subjects[index],
          email: `${suffix}-${index}@example.invalid`,
          teamNumber: teamNumbers[index],
          role: index === 0 ? "ANALYST" : "SCOUTING_LEAD",
          username: "Migrated profile",
          teamSourceRule: { mode: "INCLUDE", items: [] },
        },
      });
      const installationId = crypto.randomUUID();
      const challenge = await call("/auth/challenges", "POST", {
        clientId,
        installationId,
      });
      expect(challenge.response.status).toBe(201);
      challengeIds.push(challenge.body.data.challengeId);
      const access = await sign(subjects[index], "https://api.lovat.app", {
        azp: clientId,
      });
      const idToken = await sign(subjects[index], clientId, {
        nonce: challenge.body.data.nonce,
        auth_time: Math.floor(Date.now() / 1000),
        email_verified: true,
        name: "Synthetic user",
      });
      const registration = {
        challengeId: challenge.body.data.challengeId,
        idToken,
        installation: {
          id: installationId,
          platform: "ios",
          appVersion: "test",
        },
      };
      const key = crypto.randomUUID();
      registrationKeys.push(key);
      const result = await call("/auth/sessions", "POST", registration, {
        Authorization: `Bearer ${access}`,
        "Idempotency-Key": key,
      });
      expect(result.response.status).toBe(201);
      const headers = {
        Authorization: `Bearer ${access}`,
        "X-Lovat-Session": result.body.data.sessionToken,
      };
      sessions.push({
        headers,
        registration,
        key,
        sessionId: result.body.data.session.id,
      });
      expect(
        await db.appSession.count({
          where: { identity: { subject: subjects[index] } },
        }),
      ).toBe(1);
      expect(
        (await db.appReceipt.findFirstOrThrow({ where: { key } })).result,
      ).not.toHaveProperty("sessionToken");
    }
    // A signed, verified Google email cannot create a parallel workspace identity
    // when it belongs to an existing password account.
    {
      const installationId = crypto.randomUUID();
      const challenge = await call("/auth/challenges", "POST", {
        clientId,
        installationId,
      });
      challengeIds.push(challenge.body.data.challengeId);
      const access = await sign(subjects[3], "https://api.lovat.app", {
        azp: clientId,
      });
      const idToken = await sign(subjects[3], clientId, {
        nonce: challenge.body.data.nonce,
        auth_time: Math.floor(Date.now() / 1000),
        email_verified: true,
        email: `${suffix}-0@example.invalid`.toUpperCase(),
        name: "Independent Google identity",
      });
      const registrationKey = crypto.randomUUID();
      registrationKeys.push(registrationKey);
      const result = await call(
        "/auth/sessions",
        "POST",
        {
          challengeId: challenge.body.data.challengeId,
          idToken,
          installation: {
            id: installationId,
            platform: "ios",
            appVersion: "test",
          },
        },
        {
          Authorization: `Bearer ${access}`,
          "Idempotency-Key": registrationKey,
        },
      );
      expect(result.response.status).toBe(409);
      expect(result.body.code).toBe("account_link_required");
      expect(
        await db.appIdentity.count({ where: { issuer, subject: subjects[3] } }),
      ).toBe(0);
    }
    const first = sessions[0];
    expect(
      (await call("/workspace", "GET", undefined, first.headers)).response
        .status,
    ).toBe(403);
    const adminWorkspace = await call(
      "/workspace?season=2026",
      "GET",
      undefined,
      sessions[1].headers,
    );
    expect(adminWorkspace.response.status).toBe(200);
    expect(adminWorkspace.body.data.teamNumber).toBe(teamNumbers[1]);
    expect(adminWorkspace.body.data.stats).toMatchObject({
      reportsSubmitted: 0,
      matchesScouted: 0,
      eventsScouted: 0,
    });
    const boot = await call("/auth/bootstrap", "GET", undefined, first.headers);
    expect(boot.response.status).toBe(200);
    expect(boot.body.data.role).toBe("member");
    expect(boot.body.data.preferences.teamSourceRule).toEqual({
      mode: "INCLUDE",
      items: [],
    });
    const admin = sessions[1].headers;
    expect(
      (await call("/members", "GET", undefined, first.headers)).response.status,
    ).toBe(403);
    const directory = await call(
      "/members?role=admin",
      "GET",
      undefined,
      admin,
    );
    expect(directory.response.status).toBe(200);
    expect(directory.body.data.items).toHaveLength(1);
    const owner = directory.body.data.items[0];
    const memberPath = "/members/" + owner.membershipId;
    expect(
      (await call(memberPath, "GET", undefined, first.headers)).response.status,
    ).toBe(404);
    const detail = await call(memberPath, "GET", undefined, admin);
    expect(detail.body.data).toEqual(owner);
    const override = { workspaceDisplayNameOverride: "  Lead 🤖  " };
    const editHeaders = {
      ...admin,
      "If-Match": detail.response.headers.get("etag")!,
      "Idempotency-Key": crypto.randomUUID(),
    };
    const edited = await call(memberPath, "PATCH", override, editHeaders);
    expect(edited.response.status).toBe(200);
    expect(edited.body.data).toMatchObject({
      displayName: "Lead 🤖",
      workspaceDisplayNameOverride: "Lead 🤖",
    });
    const renameReplay = await call(memberPath, "PATCH", override, editHeaders);
    expect(renameReplay.response.headers.get("Idempotency-Replayed")).toBe(
      "true",
    );
    expect(renameReplay.body).toEqual(edited.body);
    const found = await call(
      "/members?q=lead&eligibleForPromotion=false",
      "GET",
      undefined,
      admin,
    );
    expect(found.body.data.items[0].membershipId).toBe(owner.membershipId);
    const staleLabel = await call(
      memberPath,
      "PATCH",
      { workspaceDisplayNameOverride: null },
      {
        ...editHeaders,
        "Idempotency-Key": crypto.randomUUID(),
      },
    );
    expect(staleLabel.response.status).toBe(412);
    const restored = await call(
      memberPath,
      "PATCH",
      { workspaceDisplayNameOverride: null },
      {
        ...editHeaders,
        "If-Match": edited.response.headers.get("etag")!,
        "Idempotency-Key": crypto.randomUUID(),
      },
    );
    expect(restored.body.data).toMatchObject({
      displayName: owner.displayName,
      workspaceDisplayNameOverride: null,
    });
    const keepOwner = await call(memberPath, "DELETE", undefined, {
      ...admin,
      "If-Match": restored.response.headers.get("etag")!,
      "Idempotency-Key": crypto.randomUUID(),
    });
    expect(keepOwner.response.status).toBe(409);
    expect(keepOwner.body.code).toBe("last_admin");
    const assigned = await db.appMembership.create({
      data: {
        identityId: boot.body.data.user.id,
        workspaceId: adminWorkspace.body.data.workspaceId,
        role: "member",
      },
    });
    const page = await call("/members?limit=1", "GET", undefined, admin);
    expect(page.body.data.nextCursor).toBeString();
    const next = await call(
      "/members?limit=1&cursor=" + page.body.data.nextCursor,
      "GET",
      undefined,
      admin,
    );
    expect(next.response.status).toBe(200);
    expect(
      new Set([
        page.body.data.items[0].membershipId,
        next.body.data.items[0].membershipId,
      ]),
    ).toEqual(new Set([owner.membershipId, assigned.id]));
    const promotionCandidates = await call(
      "/members?eligibleForPromotion=true",
      "GET",
      undefined,
      admin,
    );
    expect(
      promotionCandidates.body.data.items.map(
        (row: { membershipId: string }) => row.membershipId,
      ),
    ).toEqual([assigned.id]);
    const candidate = await call(
      "/members/" + assigned.id,
      "GET",
      undefined,
      admin,
    );
    const body = {
      members: [
        {
          membershipId: assigned.id,
          etag: candidate.response.headers.get("etag")!,
        },
      ],
    };
    const promoteHeaders = { ...admin, "Idempotency-Key": crypto.randomUUID() };
    expect(
      (
        await call("/members/promotions", "POST", body, {
          ...first.headers,
          "Idempotency-Key": crypto.randomUUID(),
        })
      ).response.status,
    ).toBe(403);
    expect(
      (
        await call(
          "/members/promotions",
          "POST",
          {
            members: [body.members[0], body.members[0]],
          },
          promoteHeaders,
        )
      ).response.status,
    ).toBe(422);
    expect(
      (
        await call(
          "/members/promotions",
          "POST",
          {
            members: [
              body.members[0],
              {
                membershipId: owner.membershipId,
                etag: restored.response.headers.get("etag")!,
              },
            ],
          },
          { ...promoteHeaders, "Idempotency-Key": crypto.randomUUID() },
        )
      ).response.status,
    ).toBe(409);
    expect(
      (await db.appMembership.findUniqueOrThrow({ where: { id: assigned.id } }))
        .role,
    ).toBe("member");
    const promoted = await call(
      "/members/promotions",
      "POST",
      body,
      promoteHeaders,
    );
    expect(promoted.response.status).toBe(200);
    expect(promoted.body.data).toMatchObject({
      promotedIds: [assigned.id],
      role: "admin",
    });
    const promotionReplay = await call(
      "/members/promotions",
      "POST",
      body,
      promoteHeaders,
    );
    expect(promotionReplay.response.headers.get("Idempotency-Replayed")).toBe(
      "true",
    );
    expect(promotionReplay.body).toEqual(promoted.body);
    expect(
      (await call("/auth/bootstrap", "GET", undefined, first.headers)).body.data
        .role,
    ).toBe("member");
    const addedPath = "/members/" + assigned.id;
    const promotedDetail = await call(addedPath, "GET", undefined, admin);
    const removalHeaders = {
      ...admin,
      "If-Match": promotedDetail.response.headers.get("etag")!,
      "Idempotency-Key": crypto.randomUUID(),
    };
    const removed = await call(addedPath, "DELETE", undefined, removalHeaders);
    expect(removed.response.status).toBe(204);
    expect(removed.body).toBeNull();
    expect(
      (await call(addedPath, "GET", undefined, admin)).response.status,
    ).toBe(404);
    const removalReplay = await call(
      addedPath,
      "DELETE",
      undefined,
      removalHeaders,
    );
    expect(removalReplay.response.status).toBe(204);
    expect(removalReplay.response.headers.get("Idempotency-Replayed")).toBe(
      "true",
    );
    await db.appMembership.delete({ where: { id: assigned.id } });
    expect(
      (
        await call(
          "/members?limit=1&cursor=" + page.body.data.nextCursor,
          "GET",
          undefined,
          admin,
        )
      ).response.status,
    ).toBe(409);
    // Membership operations have their own test window before session writes.
    await redis.del(
      namespace + ":rate:" + digest("write:" + boot.body.data.user.id),
      namespace + ":rate:" + digest("write:" + owner.userId),
    );
    const contactHeaders = {
      ...first.headers,
      "Idempotency-Key": crypto.randomUUID(),
    };
    const privateMessage = {
      subject: " Synthetic support request ",
      message: "Message from fixture.",
    };
    const contact = await call(
      "/contact",
      "POST",
      privateMessage,
      contactHeaders,
    );
    expect(contact.response.status).toBe(202);
    const contactKey = "app-contact:" + contact.body.data.contactId;
    const queued = await db.apiOutbox.findUniqueOrThrow({
      where: { dedupeKey: contactKey },
    });
    expect(queued.payload).toMatchObject({
      kind: "email.send",
      to: "support@example.invalid",
      subject: "Synthetic support request",
    });
    const contactReplay = await call(
      "/contact",
      "POST",
      privateMessage,
      contactHeaders,
    );
    expect(contactReplay.response.headers.get("Idempotency-Replayed")).toBe(
      "true",
    );
    expect(contactReplay.body).toEqual(contact.body);
    expect(
      (
        await call(
          "/contact",
          "POST",
          { ...privateMessage, to: "other@example.invalid" },
          contactHeaders,
        )
      ).response.status,
    ).toBe(400);
    const mismatch = await call(
      "/contact",
      "POST",
      { ...privateMessage, message: "Different" },
      contactHeaders,
    );
    expect(mismatch.response.status).toBe(409);
    const tooLong = await call(
      "/contact",
      "POST",
      { ...privateMessage, message: "🤖".repeat(281) },
      {
        ...contactHeaders,
        "Idempotency-Key": crypto.randomUUID(),
      },
    );
    expect(tooLong.response.status).toBe(422);
    for (let index = 0; index < 4; index++) {
      const result = await call("/contact", "POST", privateMessage, {
        ...contactHeaders,
        "Idempotency-Key": crypto.randomUUID(),
      });
      expect(result.response.status).toBe(202);
    }
    expect(
      (
        await call("/contact", "POST", privateMessage, {
          ...contactHeaders,
          "Idempotency-Key": crypto.randomUUID(),
        })
      ).response.status,
    ).toBe(429);
    queries = 0;
    expect(
      (await call("/auth/bootstrap", "GET", undefined, first.headers)).response
        .status,
    ).toBe(200);
    expect(queries).toBe(0);
    const replay = await call("/auth/sessions", "POST", first.registration, {
      Authorization: first.headers.Authorization,
      "Idempotency-Key": first.key,
    });
    expect(replay.response.status).toBe(200);
    expect(replay.body.data.sessionToken).toBeNull();
    expect(replay.body.data.credentialDelivery).toBe("unavailable_on_replay");
    const parallel = await Promise.all([
      call("/auth/sessions", "POST", first.registration, {
        Authorization: first.headers.Authorization,
        "Idempotency-Key": crypto.randomUUID(),
      }),
      call("/auth/sessions", "POST", first.registration, {
        Authorization: first.headers.Authorization,
        "Idempotency-Key": crypto.randomUUID(),
      }),
    ]);
    expect(parallel.every((item) => item.response.status === 409)).toBe(true);
    const pref = await call("/preferences", "GET", undefined, first.headers);
    expect(pref.response.status).toBe(200);
    forbidSQL = true;
    try {
      const warm = await call("/preferences", "GET", undefined, first.headers);
      expect(warm.response.status).toBe(200);
      expect(warm.response.headers.get("x-lovat-cache")).toBe("hit");
      const profile = await call("/me", "GET", undefined, first.headers);
      expect(profile.response.status).toBe(200);
      expect(profile.response.headers.get("x-lovat-cache")).toBe("hit");
      expect(profile.body.data.displayNameConfirmed).toBe(true);
    } finally {
      forbidSQL = false;
    }
    const tag = pref.response.headers.get("etag")!;
    expect(
      (
        await call("/preferences", "GET", undefined, {
          ...first.headers,
          "If-None-Match": tag,
        })
      ).response.status,
    ).toBe(304);
    const patchKey = crypto.randomUUID();
    const patchBody = {
      teamSourceRule: { mode: "EXCLUDE", items: [8033, 254, 8033] },
    };
    const patch = await call("/preferences", "PATCH", patchBody, {
      ...first.headers,
      "If-Match": tag,
      "Idempotency-Key": patchKey,
    });
    expect(patch.response.status).toBe(200);
    expect(patch.response.headers.get("cache-control")).toBe("no-store");
    expect(
      await db.appAudit.count({
        where: {
          actorId: boot.body.data.user.id,
          operationId: "preferences.update",
        },
      }),
    ).toBe(1);
    expect(patch.body.data.teamSourceRule).toEqual({
      mode: "EXCLUDE",
      items: [254, 8033],
    });
    expect(patch.body.data.tournamentSourceRule).toEqual({
      mode: "EXCLUDE",
      items: [],
    });
    const repeated = await call(
      "/preferences",
      "PATCH",
      { teamSourceRule: { mode: "EXCLUDE", items: [254, 8033] } },
      { ...first.headers, "If-Match": tag, "Idempotency-Key": patchKey },
    );
    expect(repeated.response.status).toBe(200);
    expect(repeated.response.headers.get("idempotency-replayed")).toBe("true");
    expect(
      (
        await call(
          "/preferences",
          "PATCH",
          { season: 2027 },
          {
            ...first.headers,
            "If-Match": tag,
            "Idempotency-Key": crypto.randomUUID(),
          },
        )
      ).response.status,
    ).toBe(412);
    const foreign = await call(
      "/preferences",
      "GET",
      undefined,
      sessions[1].headers,
    );
    expect(foreign.body.data.teamSourceRule).toEqual({
      mode: "INCLUDE",
      items: [],
    });
    expect(
      (
        await call("/preferences", "GET", undefined, {
          ...sessions[1].headers,
          "X-Lovat-Min-Revision": patch.body.meta.dataRevision,
        })
      ).response.status,
    ).toBe(409);
    const crossed = await call("/auth/bootstrap", "GET", undefined, {
      ...sessions[1].headers,
      "X-Lovat-Session": first.headers["X-Lovat-Session"],
    });
    expect(crossed.response.status).toBe(401);
    const foreignRevoke = await call(
      `/auth/sessions/${sessions[1].sessionId}`,
      "DELETE",
      undefined,
      { ...first.headers, "Idempotency-Key": crypto.randomUUID() },
    );
    expect(foreignRevoke.response.status).toBe(404);
    const logout = await call(
      "/auth/logout",
      "POST",
      {},
      { ...first.headers, "Idempotency-Key": crypto.randomUUID() },
    );
    expect(logout.response.status).toBe(200);
    expect(logout.body.data).toEqual({
      localRevoked: true,
      providerRevocation: "unsupported",
    });
    expect(
      (
        await call("/preferences", "GET", undefined, {
          ...first.headers,
          "If-None-Match": patch.response.headers.get("etag")!,
        })
      ).response.status,
    ).toBe(401);
    expect(
      (await call("/auth/bootstrap", "GET", undefined, sessions[1].headers))
        .response.status,
    ).toBe(200);
    expect(
      (
        await db.appAuthorizationIntent.findMany({
          where: { principalId: boot.body.data.user.id },
        })
      ).every((item) => item.state === "complete"),
    ).toBe(true);
    // Race two deliveries of a fresh login. Exactly one response can contain the
    // binding secret, and the challenge/session/receipt commit together.
    const installationId = crypto.randomUUID();
    const freshChallenge = await call("/auth/challenges", "POST", {
      clientId,
      installationId,
    });
    challengeIds.push(freshChallenge.body.data.challengeId);
    const freshId = await sign(subjects[1], clientId, {
      nonce: freshChallenge.body.data.nonce,
      auth_time: Math.floor(Date.now() / 1000),
      email_verified: true,
    });
    const registration = {
      challengeId: freshChallenge.body.data.challengeId,
      idToken: freshId,
      installation: {
        id: installationId,
        platform: "android",
        appVersion: "test",
      },
    };
    const concurrentKey = crypto.randomUUID();
    registrationKeys.push(concurrentKey);
    const racing = await Promise.all(
      [1, 2].map(() =>
        call("/auth/sessions", "POST", registration, {
          Authorization: sessions[1].headers.Authorization,
          "Idempotency-Key": concurrentKey,
        }),
      ),
    );
    expect(racing.map((item) => item.response.status).sort()).toEqual([
      200, 201,
    ]);
    expect(
      racing.filter((item) => item.body.data.sessionToken !== null),
    ).toHaveLength(1);
    expect(racing[0].body.data.session.id).toBe(racing[1].body.data.session.id);
    const firstPage = await call(
      "/auth/sessions?limit=1",
      "GET",
      undefined,
      sessions[1].headers,
    );
    expect(firstPage.response.status).toBe(200);
    expect(firstPage.body.data.items).toHaveLength(1);
    expect(firstPage.body.data.items[0].current).toBe(false);
    const secondPage = await call(
      `/auth/sessions?limit=1&cursor=${encodeURIComponent(firstPage.body.data.nextCursor)}`,
      "GET",
      undefined,
      sessions[1].headers,
    );
    expect(secondPage.response.status).toBe(200);
    expect(secondPage.body.data.items[0].id).toBe(sessions[1].sessionId);
    expect(secondPage.body.data.items[0].current).toBe(true);
    const newId = racing[0].body.data.session.id;
    const identity = await db.appIdentity.findUniqueOrThrow({
      where: { issuer_subject: { issuer, subject: subjects[1] } },
    });
    const unfinished = await db.appAuthorizationIntent.create({
      data: { principalId: identity.id, sessionIds: [newId] },
    });
    await authz.fence(unfinished.id, [newId]);
    expect(await redis.pttl(`${namespace}:fence:session:${newId}`)).toBe(-1);
    await auth.reconcile();
    expect(
      await redis.pttl(`${namespace}:fence:session:${newId}`),
    ).toBeGreaterThan(0);
    expect(
      (await db.appSession.findUniqueOrThrow({ where: { id: newId } }))
        .revokedAt,
    ).not.toBeNull();
    expect(
      (
        await db.appAuthorizationIntent.findUniqueOrThrow({
          where: { id: unfinished.id },
        })
      ).state,
    ).toBe("complete");
    const issued = racing.find((item) => item.body.data.sessionToken !== null)!;
    expect(
      (
        await call("/auth/bootstrap", "GET", undefined, {
          Authorization: sessions[1].headers.Authorization,
          "X-Lovat-Session": issued.body.data.sessionToken,
        })
      ).response.status,
    ).toBe(401);
    const currentPref = await call(
      "/preferences",
      "GET",
      undefined,
      sessions[1].headers,
    );
    const snapshots = await Promise.all(
      [2027, 2028].map((season) =>
        call(
          "/preferences",
          "PATCH",
          { season },
          {
            ...sessions[1].headers,
            "Idempotency-Key": crypto.randomUUID(),
            "If-Match": currentPref.response.headers.get("etag")!,
          },
        ),
      ),
    );
    expect(snapshots.map((item) => item.response.status).sort()).toEqual([
      200, 412,
    ]);
    // A fence wins over an otherwise matching cached representation.
    const workspace = (
      await call("/auth/bootstrap", "GET", undefined, sessions[1].headers)
    ).body.data.workspace.id;
    await redis.set(
      `${namespace}:fence:workspace:${workspace}`,
      "synthetic-restriction",
    );
    expect(
      (
        await call("/preferences", "GET", undefined, {
          ...sessions[1].headers,
          "If-None-Match": currentPref.response.headers.get("etag")!,
        })
      ).response.status,
    ).toBe(503);
    await redis.del(`${namespace}:fence:workspace:${workspace}`);
    const revokeKey = crypto.randomUUID();
    const revokeOwned = await call(
      `/auth/sessions/${newId}`,
      "DELETE",
      undefined,
      { ...sessions[1].headers, "Idempotency-Key": revokeKey },
    );
    expect(revokeOwned.response.status).toBe(200);
    const revokeReplay = await call(
      `/auth/sessions/${newId}`,
      "DELETE",
      undefined,
      { ...sessions[1].headers, "Idempotency-Key": revokeKey },
    );
    expect(revokeReplay.response.headers.get("idempotency-replayed")).toBe(
      "true",
    );
    const others = await call(
      "/auth/sessions/revoke-others",
      "POST",
      {},
      { ...sessions[1].headers, "Idempotency-Key": crypto.randomUUID() },
    );
    expect(others.response.status).toBe(200);
    expect(others.body.data.revokedCount).toBe(0);

    {
      const installationId = crypto.randomUUID();
      const challenge = await call("/auth/challenges", "POST", {
        clientId,
        installationId,
      });
      challengeIds.push(challenge.body.data.challengeId);
      const access = await sign(subjects[2], "https://api.lovat.app", {
        azp: clientId,
      });
      const idToken = await sign(subjects[2], clientId, {
        nonce: challenge.body.data.nonce,
        auth_time: Math.floor(Date.now() / 1000),
        email_verified: true,
        name: "Provider Name",
      });
      const registrationKey = crypto.randomUUID();
      registrationKeys.push(registrationKey);
      const registered = await call(
        "/auth/sessions",
        "POST",
        {
          challengeId: challenge.body.data.challengeId,
          idToken,
          installation: {
            id: installationId,
            platform: "ios",
            appVersion: "test",
          },
        },
        {
          Authorization: `Bearer ${access}`,
          "Idempotency-Key": registrationKey,
        },
      );
      expect(registered.response.status).toBe(201);
      expect(registered.body.data.next).toBe("profileRequired");
      const headers = {
        Authorization: `Bearer ${access}`,
        "X-Lovat-Session": registered.body.data.sessionToken,
      };
      const seeded = await call("/me", "GET", undefined, headers);
      expect(seeded.body.data.displayNameConfirmed).toBe(false);
      const named = await call(
        "/me",
        "PATCH",
        { displayName: " Lóvat 🤖 " },
        {
          ...headers,
          "If-Match": seeded.response.headers.get("etag")!,
          "Idempotency-Key": crypto.randomUUID(),
        },
      );
      expect(named.response.status).toBe(200);
      expect(named.body.data.displayName).toBe("Lóvat 🤖");
      expect(named.body.data.displayNameConfirmed).toBe(true);
      const skipped = await call(
        "/onboarding/skip-team",
        "POST",
        {},
        {
          ...headers,
          "Idempotency-Key": crypto.randomUUID(),
        },
      );
      expect(skipped.response.status).toBe(200);
      const catalog = await call(
        "/onboarding/teams?q=" + teamNumbers[0],
        "GET",
        undefined,
        headers,
      );
      expect(catalog.response.status).toBe(200);
      expect(catalog.body.data.items[0].teamNumber).toBe(teamNumbers[0]);
      const codeHeaders = {
        ...headers,
        "Idempotency-Key": crypto.randomUUID(),
      };
      const codeRequest = { teamId: catalog.body.data.items[0].teamId };
      const acceptedCode = await call(
        "/onboarding/code-requests",
        "POST",
        codeRequest,
        codeHeaders,
      );
      expect(acceptedCode.response.status).toBe(202);
      expect(acceptedCode.body.data).toEqual({ status: "accepted" });
      const replayedCode = await call(
        "/onboarding/code-requests",
        "POST",
        codeRequest,
        codeHeaders,
      );
      expect(replayedCode.body).toEqual(acceptedCode.body);
      const codeEffects = await db.apiOutbox.findMany({
        where: {
          kind: "email.team-code-request",
          payload: { path: ["teamNumber"], equals: teamNumbers[0] },
        },
      });
      expect(codeEffects).toHaveLength(1);
      expect(codeEffects[0].payload).not.toHaveProperty("code");
      const unknownCode = await call(
        "/onboarding/code-requests",
        "POST",
        { teamId: crypto.randomUUID() },
        {
          ...codeHeaders,
          "Idempotency-Key": crypto.randomUUID(),
        },
      );
      expect(unknownCode.response.status).toBe(202);
      expect(unknownCode.body.data).toEqual(acceptedCode.body.data);
      expect(
        (
          await call(
            "/onboarding/code-requests",
            "POST",
            {
              ...codeRequest,
              email: "attacker@example.invalid",
            },
            codeHeaders,
          )
        ).response.status,
      ).toBe(400);
      const joined = await call(
        "/onboarding/join",
        "POST",
        {
          teamId: catalog.body.data.items[0].teamId,
          code: suffix.replaceAll("-", "") + "0",
        },
        { ...headers, "Idempotency-Key": crypto.randomUUID() },
      );
      expect(joined.response.status).toBe(200);
      expect(joined.body.data.role).toBe("member");
      expect(joined.body.data.next).toBe("sourceIntroRequired");
      const intro = await call(
        "/onboarding/complete",
        "POST",
        {},
        {
          ...headers,
          "Idempotency-Key": crypto.randomUUID(),
        },
      );
      expect(intro.response.status).toBe(200);
      const fresh = await call("/auth/bootstrap", "GET", undefined, headers);
      expect(fresh.body.data.accountState).toBe("ready");
      expect(fresh.body.data.onboarding).toMatchObject({
        teamChoice: "joined",
        sourceIntroCompleted: true,
      });

      const optionsPath = "/preferences/options?kind=source_teams&season=2026";
      const own = await call(optionsPath, "GET", undefined, headers);
      expect(own.response.status).toBe(200);
      expect(
        own.body.data.items.map(
          (row: { teamNumber: number }) => row.teamNumber,
        ),
      ).toEqual([teamNumbers[0]]);
      const partner = await db.appWorkspace.findUniqueOrThrow({
        where: { legacyTeamNumber: teamNumbers[1] },
      });
      const grant = await db.appSourceGrant.create({
        data: {
          viewerWorkspaceId: joined.body.data.workspaceId,
          sourceWorkspaceId: partner.id,
        },
      });
      const shared = await call(optionsPath, "GET", undefined, headers);
      expect(
        shared.body.data.items.map(
          (row: { teamNumber: number }) => row.teamNumber,
        ),
      ).toEqual(teamNumbers);
      await db.appSourceGrant.update({
        where: {
          viewerWorkspaceId_sourceWorkspaceId: {
            viewerWorkspaceId: grant.viewerWorkspaceId,
            sourceWorkspaceId: grant.sourceWorkspaceId,
          },
        },
        data: { revokedAt: new Date() },
      });
      const revoked = await call(optionsPath, "GET", undefined, headers);
      expect(
        revoked.body.data.items.map(
          (row: { teamNumber: number }) => row.teamNumber,
        ),
      ).toEqual([teamNumbers[0]]);

      await db.season.upsert({
        where: { year: 2026 },
        update: {},
        create: { year: 2026 },
      });
      const instant = new Date("2026-03-18T00:00:00Z");
      await db.tournament.create({
        data: {
          key: eventKey,
          name: eventKey,
          seasonYear: 2026,
          timezone: "America/Los_Angeles",
          startDate: instant,
          endDate: instant,
          officialDataUpdatedAt: instant,
          teams: { create: teamNumbers.map((teamNumber) => ({ teamNumber })) },
        },
      });
      const events = await call(
        "/preferences/options?kind=current_events&season=2026&q=" + eventKey,
        "GET",
        undefined,
        headers,
      );
      expect(events.response.status).toBe(200);
      const [event] = events.body.data.items;
      const rosterPath = "/events/" + event.eventId + "/teams?limit=1";
      const roster = await call(rosterPath, "GET", undefined, headers);
      expect(roster.response.status).toBe(200);
      expect(roster.body.data.items[0].team.teamNumber).toBe(teamNumbers[0]);
      const rankingPath = "/events/" + event.eventId + "/rankings";
      const absentRanking = await call(rankingPath, "GET", undefined, headers);
      expect(absentRanking.response.status).toBe(200);
      expect(absentRanking.body.data.status).toBe("unavailable");
      await db.tournament.update({
        where: { key: eventKey },
        data: {
          rankingsUpdatedAt: instant,
          officialRankings: {
            labels: ["Average Ranking Points"],
            extraLabels: ["Total RP"],
            rankings: teamNumbers.map((teamNumber, index) => ({
              teamNumber,
              rank: index + 1,
              matchesPlayed: 2,
              record: { wins: 1, losses: 0, ties: 1 },
              sortOrders: [2],
              extras: [4],
            })),
          },
        },
      });
      const ranked = await call(
        rankingPath + "?limit=1",
        "GET",
        undefined,
        headers,
      );
      expect(ranked.response.status).toBe(200);
      expect(ranked.body.data.items[0]).toMatchObject({
        rank: 1,
        rankingPoints: 4,
        qualificationMatchesPlayed: 2,
      });
      const secondRank = await call(
        rankingPath + "?limit=1&cursor=" + ranked.body.data.nextCursor,
        "GET",
        undefined,
        headers,
      );
      expect(secondRank.body.data.items[0].rank).toBe(2);
      expect(
        (
          await call(rankingPath + "?limit=1", "GET", undefined, {
            ...headers,
            "If-None-Match": ranked.response.headers.get("etag")!,
          })
        ).response.status,
      ).toBe(304);
      const competition = eventKey + "_qm1";
      await db.match.create({
        data: {
          key: competition,
          tournamentKey: eventKey,
          competitionLevel: "QUALIFICATION",
          setNumber: 1,
          matchNumber: 1,
          status: "COMPLETED",
          winningAlliance: "RED",
          alliances: {
            create: [
              { color: "RED", score: 68 },
              { color: "BLUE", score: 62 },
            ],
          },
        },
      });
      await db.teamMatchData.createMany({
        data: teamNumbers.map((teamNumber, index) => ({
          key: competition + "_" + index,
          tournamentKey: eventKey,
          matchKey: competition,
          teamNumber,
          matchType: "QUALIFICATION",
          matchNumber: 1,
          alliance: index ? "BLUE" : "RED",
          station: 1,
          surrogate: false,
          disqualified: false,
        })),
      });
      const scores = await call(
        rankingPath + "?mode=average_score",
        "GET",
        undefined,
        headers,
      );
      expect(
        scores.body.data.items.map((row: { value: number }) => row.value),
      ).toEqual([68, 62]);
      await db.teamMatchData.update({
        where: { key: competition + "_1" },
        data: { disqualified: true },
      });
      const record = await call(
        rankingPath + "?mode=record",
        "GET",
        undefined,
        headers,
      );
      expect(
        record.body.data.items.map(
          (row: { value: number | null }) => row.value,
        ),
      ).toEqual([1, null]);

      // Start a fresh read window for the independent report workflow.
      await redis.del(
        namespace + ":rate:" + digest("read:" + fresh.body.data.user.id),
      );
      const reportOwner = await db.appIdentity.findUniqueOrThrow({
        where: { issuer_subject: { issuer, subject: subjects[1] } },
        select: { id: true },
      });
      await redis.del(namespace + ":rate:" + digest("write:" + reportOwner.id));
      const reportId = crypto.randomUUID();
      const reportScouter = await db.scouter.create({
        data: {
          name: "Report fixture source",
          sourceTeamNumber: teamNumbers[1],
        },
      });
      await db.gameReport.create({
        data: {
          uuid: reportId,
          scouterUuid: reportScouter.uuid,
          teamMatchKey: competition + "_0",
          seasonYear: 2026,
          gameId: "fixture",
          gameVersion: 1,
          reportVersion: 1,
          startTime: instant,
          endTime: new Date(instant.getTime() + 1000),
          data: {
            notes: "Captured note",
            events: [
              { type: "fixture", elapsedMs: 200 },
              { type: "fixture", elapsedMs: 200 },
              { type: "fixture", elapsedMs: -100 },
            ],
          },
        },
      });
      const writerRevision = await db.analysisRevision.findUniqueOrThrow({
        where: { teamNumber: teamNumbers[0] },
      });
      await db.gameReport.update({
        where: { uuid: reportId },
        data: { reliability: "VERIFIED" },
      });
      const publishedRevision = await db.analysisRevision.findUniqueOrThrow({
        where: { teamNumber: teamNumbers[0] },
      });
      expect(publishedRevision.revision).toBe(writerRevision.revision + 1n);
      expect(
        await db.apiOutbox.count({
          where: {
            dedupeKey:
              "analysis:" + teamNumbers[0] + ":" + publishedRevision.revision,
          },
        }),
      ).toBe(1);
      await db.gameReport.update({
        where: { uuid: reportId },
        data: { reliability: "UNVERIFIED" },
      });
      const owner = sessions[1].headers;
      const notesPath = "/reports/" + reportId + "/notes";
      const flagsPath = "/reports/" + reportId + "/flag";
      const timelinePath = "/reports/" + reportId + "/timeline?limit=2";
      const initialNotes = await call(notesPath, "GET", undefined, owner);
      expect(initialNotes.response.status).toBe(200);
      expect(initialNotes.body.data).toMatchObject({
        text: "Captured note",
        canEdit: true,
        correctedBy: null,
      });
      expect(
        (await call(notesPath, "GET", undefined, headers)).response.status,
      ).toBe(404);
      const grantKey = {
        viewerWorkspaceId: grant.viewerWorkspaceId,
        sourceWorkspaceId: grant.sourceWorkspaceId,
      };
      await db.appSourceGrant.update({
        where: { viewerWorkspaceId_sourceWorkspaceId: grantKey },
        data: { revokedAt: null },
      });
      const sharedNote = await call(notesPath, "GET", undefined, headers);
      expect(sharedNote.body.data).toMatchObject({
        text: "Captured note",
        canEdit: false,
      });
      const overviewPath = "/reports/" + reportId;
      const ownOverview = await call(overviewPath, "GET", undefined, owner);
      expect(ownOverview.response.status).toBe(200);
      expect(ownOverview.body.data).toMatchObject({
        reportId,
        match: { label: "Q1", alliances: { red: { result: { score: 68 } } } },
        metricsStatus: "unsupported",
        groups: [],
        notes: { resourceEtag: initialNotes.response.headers.get("etag") },
        capabilities: { canFlag: true, canEditNotes: true },
      });
      const sharedOverview = await call(
        overviewPath,
        "GET",
        undefined,
        headers,
      );
      expect(sharedOverview.response.status).toBe(200);
      expect(sharedOverview.body.data).toMatchObject({
        attribution: { scouter: { attributionKind: "unknown" } },
        notes: { resourceEtag: sharedNote.response.headers.get("etag") },
        capabilities: { canEditNotes: false },
      });
      const knownReportId = crypto.randomUUID();
      await db.gameReport.create({
        data: {
          uuid: knownReportId,
          scouterUuid: reportScouter.uuid,
          teamMatchKey: competition + "_0",
          seasonYear: 2026,
          gameId: "frc-2026",
          gameVersion: 1,
          reportVersion: 1,
          startTime: instant,
          endTime: new Date(instant.getTime() + 1000),
          data: {
            notes: "",
            robotRoles: ["SCORING"],
            mobility: "BOTH",
            beached: "NEITHER",
            feederTypes: [],
            intakeType: "GROUND",
            driverAbility: 3,
            accuracy: 100,
            disrupts: false,
            defenseEffectiveness: 0,
            scoresWhileMoving: false,
            autoClimb: "NOT_ATTEMPTED",
            endgameClimb: "NOT_ATTEMPTED",
            events: [
              [0, 2, 8],
              [1, 0, 2],
              [2, 1, 2, 8],
            ],
          },
        },
      });
      const known = await call(
        "/reports/" + knownReportId,
        "GET",
        undefined,
        owner,
      );
      expect(known.response.status).toBe(200);
      expect(known.body.data.roles).toEqual([
        { optionId: "scoring", label: "Scoring" },
      ]);
      expect(known.body.data.groups[0].items).toContainEqual(
        expect.objectContaining({
          descriptor: expect.objectContaining({ metricId: "autoPoints" }),
          result: expect.objectContaining({
            value: 8,
            availability: "available",
          }),
        }),
      );
      await db.gameReport.delete({ where: { uuid: knownReportId } });
      const edit = (value: typeof initialNotes, portion = owner) => ({
        ...portion,
        "Idempotency-Key": crypto.randomUUID(),
        "If-Match": value.response.headers.get("etag")!,
      });
      expect(
        (
          await call(
            notesPath,
            "PATCH",
            { text: "Foreign edit" },
            edit(sharedNote, headers),
          )
        ).response.status,
      ).toBe(403);
      const noteEdit = edit(initialNotes);
      expect(
        (await call(notesPath, "PATCH", { text: "bad\u0000value" }, noteEdit))
          .response.status,
      ).toBe(422);
      const noteChanged = await call(
        notesPath,
        "PATCH",
        { text: "Updated\r\nline" },
        noteEdit,
      );
      expect(noteChanged.response.status).toBe(200);
      expect(noteChanged.body.data).toMatchObject({
        text: "Updated\nline",
        canEdit: true,
        revision: "1",
      });
      const readAfterEdit = await call(overviewPath, "GET", undefined, {
        ...owner,
        "If-None-Match": ownOverview.response.headers.get("etag")!,
        "X-Lovat-Min-Revision": noteChanged.body.meta.dataRevision,
      });
      expect(readAfterEdit.response.status).toBe(200);
      expect(readAfterEdit.body.data.notes).toMatchObject({
        text: "Updated\nline",
        resourceEtag: noteChanged.response.headers.get("etag"),
      });
      const noteReplay = await call(
        notesPath,
        "PATCH",
        { text: "Updated\nline" },
        noteEdit,
      );
      expect(noteReplay.response.headers.get("Idempotency-Replayed")).toBe(
        "true",
      );
      expect(noteReplay.body).toEqual(noteChanged.body);
      expect(
        await db.appReportNoteCorrection.count({ where: { reportId } }),
      ).toBe(1);
      expect(
        (
          await db.appReportNoteCorrection.findFirstOrThrow({
            where: { reportId },
          })
        ).originalText,
      ).toBe("Captured note");
      expect(
        (await call(notesPath, "PATCH", { text: "Stale" }, edit(initialNotes)))
          .response.status,
      ).toBe(412);
      const externalNotes = await call(notesPath, "GET", undefined, headers);
      expect(externalNotes.body.data).toMatchObject({
        text: "Updated\nline",
        correctedBy: null,
        canEdit: false,
      });
      expect(
        (
          await call(notesPath, "GET", undefined, {
            ...owner,
            "X-Lovat-Min-Revision": noteChanged.body.meta.dataRevision,
          })
        ).body.data.revision,
      ).toBe("1");
      expect(
        (
          await call(notesPath, "GET", undefined, {
            ...headers,
            "X-Lovat-Min-Revision": noteChanged.body.meta.dataRevision,
          })
        ).response.status,
      ).toBe(409);

      const timeline = await call(timelinePath, "GET", undefined, headers);
      expect(timeline.response.status).toBe(200);
      expect(timeline.body.data.items).toMatchObject([
        { sequence: 0, elapsedMs: 200 },
        { sequence: 1, elapsedMs: 200 },
      ]);
      const timelineKeys = await redis.keys(
        `${namespace}:projection:report-timeline-v1:*`,
      );
      expect(timelineKeys).toHaveLength(1);
      const [timelineKey] = timelineKeys;
      expect(await redis.ttl(timelineKey)).toBeGreaterThan(0);
      const cachedTimeline = await redis.get(timelineKey);
      await redis.set(timelineKey, '{"invalid":true}');
      const repairedTimeline = await call(timelinePath, "GET", undefined, {
        ...headers,
        "If-None-Match": timeline.response.headers.get("etag")!,
      });
      expect(repairedTimeline.response.status).toBe(304);
      expect(await redis.get(timelineKey)).toBe(cachedTimeline);
      const timelineMore = await call(
        timelinePath + "&cursor=" + timeline.body.data.nextCursor,
        "GET",
        undefined,
        headers,
      );
      expect(timelineMore.body.data.items[0]).toMatchObject({
        sequence: 2,
        elapsedMs: -100,
        anomalies: ["clock_before_start", "clock_out_of_order", "unknown_type"],
      });

      const sharedFlag = await call(flagsPath, "GET", undefined, headers);
      expect(sharedFlag.body.data.isFlagged).toBe(false);
      const flagEdit = edit(sharedFlag, headers);
      const flagged = await call(
        flagsPath,
        "PUT",
        { isFlagged: true },
        flagEdit,
      );
      expect(flagged.response.status).toBe(200);
      expect(flagged.body.data).toMatchObject({
        isFlagged: true,
        revision: "1",
      });
      expect(
        (await call(flagsPath, "GET", undefined, owner)).body.data.isFlagged,
      ).toBe(false);
      expect(
        (await db.gameReport.findUniqueOrThrow({ where: { uuid: reportId } }))
          .reliability,
      ).toBe("UNVERIFIED");
      await db.appSourceGrant.update({
        where: { viewerWorkspaceId_sourceWorkspaceId: grantKey },
        data: { revokedAt: new Date() },
      });
      expect(
        (
          await call(flagsPath, "GET", undefined, {
            ...headers,
            "If-None-Match": flagged.response.headers.get("etag")!,
          })
        ).response.status,
      ).toBe(404);
      expect(
        (await call(flagsPath, "PUT", { isFlagged: true }, flagEdit)).response
          .status,
      ).toBe(404);
      expect(
        (
          await call(timelinePath, "GET", undefined, {
            ...headers,
            "If-None-Match": timeline.response.headers.get("etag")!,
          })
        ).response.status,
      ).toBe(404);
      expect(
        (
          await call(overviewPath, "GET", undefined, {
            ...headers,
            "If-None-Match": sharedOverview.response.headers.get("etag")!,
          })
        ).response.status,
      ).toBe(404);
      expect(await redis.get(timelineKey)).toBe(cachedTimeline);

      const operational = "/scouting/" + event.eventId;
      const assigned = await call(
        operational + "/assignees",
        "GET",
        undefined,
        owner,
      );
      expect(assigned.response.status).toBe(200);
      expect(assigned.body.data.items).toContainEqual({
        scouterId: reportScouter.uuid,
        displayName: "Report fixture source",
        eligible: true,
        archived: false,
      });
      const ownResponses = await call(
        operational + "/responses?q=report%20fixture&station=R1",
        "GET",
        undefined,
        owner,
      );
      expect(ownResponses.response.status).toBe(200);
      expect(ownResponses.body.data.items).toHaveLength(1);
      expect(ownResponses.body.data.items[0]).toMatchObject({
        reportId,
        station: "R1",
        matchLabel: "Q1",
        captureRevision: timeline.body.data.captureRevision,
      });
      expect(ownResponses.body.data.items[0]).not.toHaveProperty("notes");
      expect(
        (
          await call(
            operational + "/responses?q=Captured%20note",
            "GET",
            undefined,
            owner,
          )
        ).body.data.items,
      ).toHaveLength(0);
      await db.appSourceGrant.update({
        where: { viewerWorkspaceId_sourceWorkspaceId: grantKey },
        data: { revokedAt: null },
      });
      const foreignResponses = await call(
        operational + "/responses",
        "GET",
        undefined,
        headers,
      );
      expect(foreignResponses.body.data.items).toHaveLength(0);
      expect(
        (
          await call(
            operational + "/responses?scouterId=" + reportScouter.uuid,
            "GET",
            undefined,
            headers,
          )
        ).response.status,
      ).toBe(422);
      await db.scouter.update({
        where: { uuid: reportScouter.uuid },
        data: { archived: true },
      });
      expect(
        (await call(operational + "/assignees", "GET", undefined, owner)).body
          .data.items,
      ).not.toContainEqual(
        expect.objectContaining({ scouterId: reportScouter.uuid }),
      );
      expect(
        (await call(operational + "/responses", "GET", undefined, owner)).body
          .data.items[0].reportId,
      ).toBe(reportId);
      const reportMatchIds = ownResponses.body.data.items.map(
        (item: { matchId: string }) => item.matchId,
      );
      await db.appResourceMapping.deleteMany({
        where: { id: { in: reportMatchIds }, kind: "match" },
      });
      await db.team.createMany({
        data: extraTeams.map((number) => ({
          number,
          name: "Extra shift fixture",
        })),
      });
      const nextMatch = eventKey + "_qm2";
      await db.match.create({
        data: {
          key: nextMatch,
          tournamentKey: eventKey,
          competitionLevel: "QUALIFICATION",
          setNumber: 1,
          matchNumber: 2,
          status: "SCHEDULED",
        },
      });
      await db.teamMatchData.createMany({
        data: [...teamNumbers, ...extraTeams].map((teamNumber, index) => ({
          key: nextMatch + "_" + index,
          tournamentKey: eventKey,
          matchKey: nextMatch,
          teamNumber,
          matchType: "QUALIFICATION",
          matchNumber: 2,
          alliance: index < 3 ? "RED" : "BLUE",
          station: (index % 3) + 1,
          disqualified: false,
          surrogate: false,
        })),
      });
      const activeScout = await db.scouter.create({
        data: {
          name: "Shift fixture",
          sourceTeamNumber: teamNumbers[1],
        },
      });
      await redis.del(
        namespace +
          ":rate:" +
          digest(
            "write:" +
              (
                await db.appIdentity.findUniqueOrThrow({
                  where: { issuer_subject: { issuer, subject: subjects[1] } },
                  select: { id: true },
                })
              ).id,
          ),
      );
      const shiftPath = operational + "/shifts";
      const savedShifts = await call(shiftPath, "GET", undefined, owner);
      expect(savedShifts.response.status).toBe(200);
      expect(savedShifts.body.data.items).toEqual([]);
      const id = (
        await db.appResourceMapping.findUniqueOrThrow({
          where: { kind_legacyKey: { kind: "match", legacyKey: nextMatch } },
          select: { id: true },
        })
      ).id;
      const draft = {
        shiftId: crypto.randomUUID(),
        label: "Sunday",
        competitionLevel: "quals",
        fromMatchId: id,
        toMatchId: id,
        slots: { R1: [], R2: [], R3: [], B1: [], B2: [], B3: [] },
      };
      const previewInput = {
        scheduleRevision: savedShifts.body.data.scheduleRevision,
        baseRevision: savedShifts.body.data.revision,
        shifts: [draft],
        eligibleScouterIds: [activeScout.uuid],
      };
      expect(
        (await call(shiftPath + "/preview", "POST", previewInput, headers))
          .response.status,
      ).toBe(403);
      const preview = await call(
        shiftPath + "/preview",
        "POST",
        previewInput,
        owner,
      );
      expect(preview.response.status).toBe(200);
      expect(preview.body.data).toMatchObject({
        unassignedCount: 5,
        proposedShifts: [{ slots: { R1: [activeScout.uuid] } }],
      });
      expect(
        await db.scouterScheduleShift.count({
          where: { tournamentKey: eventKey },
        }),
      ).toBe(0);
      const saveInput = {
        scheduleRevision: previewInput.scheduleRevision,
        shifts: preview.body.data.proposedShifts,
      };
      const shiftEdit = edit(savedShifts, owner);
      const savedPlan = await call(shiftPath, "PUT", saveInput, shiftEdit);
      expect(savedPlan.response.status).toBe(200);
      expect(savedPlan.body.data.items[0]).toMatchObject({
        label: "Sunday",
        slots: { R1: [activeScout.uuid] },
      });
      const oldCollection = await collectionSchedule({
        db,
        params: { tournament: eventKey },
        collectionTeam: teamNumbers[1],
      } as Context);
      expect(oldCollection.data[0]).toMatchObject({
        matchNumber: 2,
        matchType: 0,
        scouters: {
          [activeScout.uuid]: { team: teamNumbers[0], alliance: "red" },
        },
      });
      const currentCoverage = await call(
        operational + "/coverage?shiftId=" + draft.shiftId,
        "GET",
        undefined,
        owner,
      );
      expect(currentCoverage.response.status).toBe(200);
      expect(currentCoverage.body.data.summary).toMatchObject({
        eligibleTargets: 6,
        assignedTargets: 1,
        completedAssignments: 0,
        missedAssignments: 0,
      });
      expect(
        currentCoverage.body.data.groups[0].matches[0].slots[0],
      ).toMatchObject({
        station: "R1",
        state: "pending",
        assignments: [{ scouterId: activeScout.uuid, state: "pending" }],
      });
      const planReplay = await call(shiftPath, "PUT", saveInput, shiftEdit);
      expect(planReplay.response.status).toBe(200);
      expect(planReplay.response.headers.get("Idempotency-Replayed")).toBe(
        "true",
      );
      expect(planReplay.body).toEqual(savedPlan.body);
      await db.match.update({
        where: { key: nextMatch },
        data: {
          status: "COMPLETED",
          postResultTime: new Date(Date.now() - 20 * 60000),
        },
      });
      const protectedPlan = await call(
        shiftPath,
        "PUT",
        { scheduleRevision: saveInput.scheduleRevision, shifts: [] },
        edit(savedPlan, owner),
      );
      expect(protectedPlan.response.status).toBe(409);
      expect(protectedPlan.body.code).toBe("protected_assignment");

      const afterDeadline = await call(
        operational + "/coverage?shiftId=" + draft.shiftId,
        "GET",
        undefined,
        owner,
      );
      expect(afterDeadline.body.data.groups[0].matches[0].slots[0].state).toBe(
        "missed",
      );
      const savedETag = savedPlan.response.headers.get("etag")!;
      await db.gameReport.createMany({
        data: [1, 2].map(() => ({
          uuid: crypto.randomUUID(),
          scouterUuid: activeScout.uuid,
          teamMatchKey: nextMatch + "_0",
          seasonYear: 2026,
          gameId: "fixture",
          gameVersion: 1,
          reportVersion: 1,
          startTime: instant,
          endTime: new Date(instant.getTime() + 1000),
          data: { notes: "" },
        })),
      });
      const covered = await call(
        operational + "/coverage?shiftId=" + draft.shiftId,
        "GET",
        undefined,
        owner,
      );
      expect(covered.body.data.summary).toMatchObject({
        completedAssignments: 1,
        coveredTargets: 1,
        missedAssignments: 0,
      });
      expect(covered.body.data.groups[0].matches[0].slots[0]).toMatchObject({
        reportCount: 2,
        completedAssignmentCount: 1,
        state: "complete",
      });
      await redis.del(namespace + ":rate:" + digest("read:" + reportOwner.id));
      const totals = await call(
        operational + "/scouters?q=shift%20fixture",
        "GET",
        undefined,
        owner,
      );
      expect(totals.body.data.items[0]).toMatchObject({
        reportCount: 2,
        assignedCount: 1,
        completedCount: 1,
        missedCount: 0,
      });
      expect(
        (
          await call(shiftPath, "GET", undefined, {
            ...owner,
            "If-None-Match": savedETag,
          })
        ).response.status,
      ).toBe(304);
      // Start a separate read window for the event schedule projections.
      await redis.del(
        namespace + ":rate:" + digest("read:" + fresh.body.data.user.id),
      );
      const eventSchedulePath = "/events/" + event.eventId + "/matches";
      const permitted = "sourceWorkspaceIds=" + grant.sourceWorkspaceId;
      const published = await call(
        eventSchedulePath + "?limit=1&" + permitted,
        "GET",
        undefined,
        headers,
      );
      expect(published.response.status).toBe(200);
      expect(published.body.data.filterOptions.rosterRevision).toBe(
        roster.body.data.rosterRevision,
      );
      const official = published.body.data.items[0].match;
      expect(official).toMatchObject({
        label: "Q1",
        resultStatus: "final",
        winningAlliance: "red",
        coverage: { sharedReportCount: 1, ownReportCount: 0 },
        alliances: {
          red: { result: { score: 68 } },
          blue: { result: { score: 62 } },
        },
      });
      expect(
        official.alliances.red.stations[0].coverage.displayReport,
      ).toBeNull();
      const historyPath =
        "/team/" + roster.body.data.items[0].team.teamId + "/matches";
      const historyQuery = "?eventIds=" + event.eventId + "&" + permitted;
      const history = await call(
        historyPath + historyQuery,
        "GET",
        undefined,
        headers,
      );
      expect(history.response.status).toBe(200);
      expect(history.body.data).toMatchObject({
        team: { teamNumber: teamNumbers[0] },
        scope: {
          season: 2026,
          eventIds: [event.eventId],
          sourceWorkspaceIds: [grant.sourceWorkspaceId],
        },
      });
      expect(history.body.data.items[0]).toMatchObject({
        matchId: official.matchId,
        label: "Q1",
        coverage: { sharedReportCount: 1 },
      });
      expect(
        (
          await call(historyPath + historyQuery, "GET", undefined, {
            ...headers,
            "If-None-Match": history.response.headers.get("etag")!,
          })
        ).response.status,
      ).toBe(304);
      expect(
        (
          await call(
            historyPath + historyQuery + "&level=playoff",
            "GET",
            undefined,
            headers,
          )
        ).body.data.items,
      ).toEqual([]);
      expect(
        (
          await call(
            historyPath + historyQuery + "&season=2025",
            "GET",
            undefined,
            headers,
          )
        ).response.status,
      ).toBe(422);
      const teamNotesPath =
        historyPath.replace(/\/matches$/, "/notes") + historyQuery;
      const noteList = await call(teamNotesPath, "GET", undefined, headers);
      expect(noteList.response.status).toBe(200);
      const [note] = noteList.body.data.items;
      expect(note).toMatchObject({
        eventId: event.eventId,
        matchId: official.matchId,
        matchLabel: "Q1",
        attribution: {
          scouter: { displayName: "Scouter", attributionKind: "unknown" },
        },
        canEditNotes: false,
      });
      const noteResource = await call(
        "/reports/" + note.reportId + "/notes",
        "GET",
        undefined,
        headers,
      );
      expect(noteResource.response.status).toBe(200);
      expect(note.text).toBe(noteResource.body.data.text);
      expect(note.noteRevision).toBe(noteResource.body.data.revision);

      const matchReportPath = "/matches/" + official.matchId + "/reports";
      const matchReportList = await call(
        matchReportPath + "?" + permitted + "&alliance=red&hasNotes=true",
        "GET",
        undefined,
        headers,
      );
      expect(matchReportList.response.status).toBe(200);
      expect(matchReportList.body.data).toMatchObject({
        matchId: official.matchId,
        visibleReportCount: 1,
        items: [
          {
            reportId: note.reportId,
            participantId:
              official.alliances.red.stations[0].participant.participantId,
            attribution: { scouter: { attributionKind: "unknown" } },
            note: { text: note.text },
          },
        ],
      });
      const permittedTwice = await call(
        eventSchedulePath + "?" + permitted + "&" + permitted,
        "GET",
        undefined,
        headers,
      );
      expect(permittedTwice.response.status).toBe(400);
      expect(
        (
          await call(
            eventSchedulePath +
              "?" +
              permitted +
              "&sourceWorkspaceIds=" +
              grant.viewerWorkspaceId,
            "GET",
            undefined,
            headers,
          )
        ).response.status,
      ).toBe(200);
      const scheduleNext = await call(
        eventSchedulePath +
          "?limit=1&" +
          permitted +
          "&cursor=" +
          published.body.data.nextCursor,
        "GET",
        undefined,
        headers,
      );
      expect(scheduleNext.body.data.items[0].match.label).toBe("Q2");
      const metricReports = [];
      for (const [index, rating] of [3, 5, 1, 4].entries()) {
        const legacy = await db.scoutReport.create({
          data: {
            teamMatchKey: competition + "_" + (index === 1 ? 1 : 0),
            scouterUuid: reportScouter.uuid,
            startTime: instant,
            submittedAt: instant,
            training: index === 2,
            reliability: index === 3 ? "FLAGGED" : "VERIFIED",
            notes: "",
            robotRoles: index === 0 ? ["SCORING", "FEEDING"] : ["SCORING"],
            driverAbility: rating,
            defenseEffectiveness: 0,
            beached: "NEITHER",
            intakeType: "GROUND",
            fieldTraversal: "TRENCH",
            scoresWhileMoving: false,
            disrupts: false,
            endgameClimb: "NOT_ATTEMPTED",
            autoClimb: "NOT_ATTEMPTED",
          },
        });
        metricReports.push(legacy.uuid);
      }
      const metricsPath =
        historyPath.replace(/\/matches$/, "/metrics") + historyQuery;
      const revisionSubjects = [0, ...teamNumbers];
      const revisions = await metricRevisions(revisionSubjects);
      await redis.mset(
        Object.fromEntries(
          revisionSubjects.map((team, index) => [
            metricPrefix + "revision:" + team,
            revisions[index],
          ]),
        ),
      );
      const metricGrid = await call(metricsPath, "GET", undefined, headers);
      expect(metricCacheEvents.at(-1)?.stored).toBeGreaterThan(0);
      expect(metricGrid.response.status).toBe(200);
      expect(metricGrid.body.data.sourceSummary).toEqual({
        reportCount: 1,
        matchCount: 1,
      });
      const metrics = metricGrid.body.data.groups.flatMap(
        (group: { items: unknown[] }) => group.items,
      );
      expect(metrics).toContainEqual(
        expect.objectContaining({
          descriptor: expect.objectContaining({ metricId: "driverAbility" }),
          result: expect.objectContaining({
            value: 3,
            samples: {
              reportCount: 1,
              matchCount: 1,
              missingMatchCount: 0,
              excludedReportCount: 1,
            },
            rank: expect.objectContaining({ position: 2, population: 2 }),
          }),
        }),
      );
      expect(metrics).toContainEqual(
        expect.objectContaining({
          descriptor: expect.objectContaining({ metricId: "accuracy" }),
          result: expect.objectContaining({
            value: null,
            rank: null,
            samples: {
              reportCount: 1,
              matchCount: 0,
              missingMatchCount: 1,
              excludedReportCount: 1,
            },
          }),
        }),
      );
      expect(
        (
          await call(metricsPath, "GET", undefined, {
            ...headers,
            "If-None-Match": metricGrid.response.headers.get("etag")!,
          })
        ).response.status,
      ).toBe(304);
      expect(metricCacheEvents.at(-1)).toMatchObject({ misses: 0, stored: 0 });
      expect(metricCacheEvents.at(-1)?.hits).toBeGreaterThan(0);
      const breakdownPath = historyPath.replace(/\/matches$/, "/breakdowns");
      const breakdown = await call(
        breakdownPath + historyQuery,
        "GET",
        undefined,
        headers,
      );
      expect(breakdown.response.status).toBe(200);
      const roles = breakdown.body.data.items.find(
        (row: { metricId: string }) => row.metricId === "robotRole",
      );
      expect(roles).toMatchObject({
        selectionKind: "multiple",
        denominatorKind: "report",
        answeredCount: 1,
        missingCount: 0,
      });
      expect(roles.options).toContainEqual({
        optionId: "SCORING",
        label: "Scoring",
        count: 1,
        share: 1,
      });
      expect(roles.options).toContainEqual({
        optionId: "FEEDING",
        label: "Feeding",
        count: 1,
        share: 1,
      });
      const breakdownDetail = await call(
        breakdownPath + "/robotRole" + historyQuery + "&optionIds=FEEDING",
        "GET",
        undefined,
        headers,
      );
      expect(breakdownDetail.response.status).toBe(200);
      expect(breakdownDetail.body.data.items).toMatchObject([
        {
          matchId: official.matchId,
          selectedOptionIds: ["SCORING", "FEEDING"],
          attribution: { scouter: { attributionKind: "unknown" } },
        },
      ]);
      const teamOverviewPath =
        historyPath.replace(/\/matches$/, "/overview") + historyQuery;
      const teamOverview = await call(
        teamOverviewPath,
        "GET",
        undefined,
        headers,
      );
      expect(teamOverview.response.status).toBe(200);
      expect(teamOverview.body.data).toMatchObject({
        official: { eventId: event.eventId, rank: 1 },
        participantIds: [roster.body.data.items[0].participantId],
        scoreSeries: {
          items: [{ matchId: official.matchId, total: 0, auto: 0, teleop: 0 }],
        },
        history: { state: "unavailable" },
      });
      const picklistCatalogPath =
        "/picklists/catalog?season=2026&eventId=" +
        event.eventId +
        historyQuery.replace("?", "&");
      const picklistCatalog = await call(
        picklistCatalogPath,
        "GET",
        undefined,
        headers,
      );
      expect(picklistCatalog.response.status).toBe(200);
      expect(picklistCatalog.body.data.cohort.teamCount).toBe(2);
      expect(picklistCatalog.body.data.metrics).toContainEqual(
        expect.objectContaining({
          metricId: "driverAbility",
          direction: "higher",
          eligible: true,
        }),
      );
      expect(picklistCatalog.body.data.metrics).toContainEqual(
        expect.objectContaining({
          metricId: "accuracy",
          eligible: false,
          reasonCode: "missing_observations",
        }),
      );
      await redis.del(namespace + ":rate:" + digest("write:" + reportOwner.id));
      const picklistPreview = await call(
        "/picklists/preview",
        "POST",
        {
          scope: {
            season: 2026,
            eventId: event.eventId,
            eventIds: [event.eventId],
            sourceWorkspaceIds: [grant.sourceWorkspaceId],
          },
          weights: [{ metricId: "driverAbility", weight: 1.5 }],
        },
        owner,
      );
      expect(picklistPreview.response.status).toBe(200);
      expect(picklistPreview.body.data.rows).toMatchObject([
        { teamNumber: teamNumbers[1], score: 100, position: 1 },
        { teamNumber: teamNumbers[0], score: 0, position: 2 },
      ]);
      const detailPath =
        historyPath.replace(/\/matches$/, "/metrics/driverAbility") +
        historyQuery;
      const firstDetail = await call(detailPath, "GET", undefined, headers);
      expect(firstDetail.response.status).toBe(200);
      expect(firstDetail.body.data).toMatchObject({
        summary: { value: 3, rank: { position: 2, population: 2 } },
        comparison: { value: 4, difference: -1, eligibleTeamCount: 2 },
        items: [
          {
            matchId: official.matchId,
            matchLabel: "Q1",
            value: 3,
            reportCount: 1,
          },
        ],
      });
      const [observation] = firstDetail.body.data.items;
      const originalReport = await call(
        "/reports/" + observation.reportIds[0],
        "GET",
        undefined,
        headers,
      );
      expect(originalReport.response.status).toBe(200);

      const laterMetricReport = await db.scoutReport.create({
        data: {
          teamMatchKey: nextMatch + "_0",
          scouterUuid: reportScouter.uuid,
          startTime: instant,
          submittedAt: instant,
          notes: "",
          robotRoles: ["SCORING"],
          driverAbility: 4,
          defenseEffectiveness: 0,
          beached: "NEITHER",
          intakeType: "GROUND",
          fieldTraversal: "TRENCH",
          scoresWhileMoving: false,
          disrupts: false,
          endgameClimb: "NOT_ATTEMPTED",
          autoClimb: "NOT_ATTEMPTED",
        },
      });
      metricReports.push(laterMetricReport.uuid);
      const firstPage = await call(
        detailPath + "&limit=1",
        "GET",
        undefined,
        headers,
      );
      expect(
        firstPage.body.data.items.map(
          (row: { matchLabel: string }) => row.matchLabel,
        ),
      ).toEqual(["Q1"]);
      const nextPage =
        detailPath + "&limit=1&cursor=" + firstPage.body.data.nextCursor;
      const secondPage = await call(nextPage, "GET", undefined, headers);
      expect(
        secondPage.body.data.items.map(
          (row: { matchLabel: string }) => row.matchLabel,
        ),
      ).toEqual(["Q2"]);
      await db.scoutReport.update({
        where: { uuid: laterMetricReport.uuid },
        data: { driverAbility: 2 },
      });
      expect(
        (await call(nextPage, "GET", undefined, headers)).response.status,
      ).toBe(409);
      await db.scoutReport.deleteMany({
        where: { uuid: { in: metricReports } },
      });
      await db.appSourceGrant.update({
        where: { viewerWorkspaceId_sourceWorkspaceId: grantKey },
        data: { revokedAt: new Date() },
      });
      expect(
        (
          await call(
            eventSchedulePath + "?" + permitted,
            "GET",
            undefined,
            headers,
          )
        ).response.status,
      ).toBe(403);
      expect(
        (await call(historyPath + historyQuery, "GET", undefined, headers))
          .response.status,
      ).toBe(403);
      expect(
        (await call(teamNotesPath, "GET", undefined, headers)).response.status,
      ).toBe(403);
      const publicFacts = await call(
        eventSchedulePath + "?limit=1",
        "GET",
        undefined,
        headers,
      );
      expect(publicFacts.body.data.items[0].match).toMatchObject({
        label: "Q1",
        coverage: { ownReportCount: 0, sharedReportCount: 0 },
        alliances: {
          red: { result: { score: 68 } },
          blue: { result: { score: 62 } },
        },
      });

      const teamOnlyInSecondMatch = extraTeams[0];
      await db.teamTournament.create({
        data: { tournamentKey: eventKey, teamNumber: teamOnlyInSecondMatch },
      });
      const secondMatchTeam = await db.appResourceMapping.findUniqueOrThrow({
        where: {
          kind_legacyKey: {
            kind: "team",
            legacyKey: String(teamOnlyInSecondMatch),
          },
        },
      });
      const filteredSchedule = await call(
        eventSchedulePath + "?teamId=" + secondMatchTeam.id,
        "GET",
        undefined,
        headers,
      );
      expect(filteredSchedule.response.status).toBe(200);
      expect(filteredSchedule.body.data).toMatchObject({
        scheduleStatus: "partial",
        items: [{ kind: "match", match: { label: "Q2" } }],
      });

      await db.teamTournament.deleteMany({
        where: { tournamentKey: eventKey, teamNumber: teamOnlyInSecondMatch },
      });

      const ownerIdentity = await db.appIdentity.findUniqueOrThrow({
        where: { issuer_subject: { issuer, subject: subjects[1] } },
        select: { id: true },
      });
      await redis.del(
        namespace + ":rate:" + digest("read:" + ownerIdentity.id),
      );
      const homePath = "/events/" + event.eventId + "/home";
      const home = await call(homePath, "GET", undefined, owner);
      expect(home.response.status).toBe(200);
      expect(home.body.data).toMatchObject({
        selectedTeam: { teamNumber: teamNumbers[1] },
        currentMatch: { reason: "latest_result", match: { label: "Q1" } },
        nextTeamMatch: null,
        nextTeamMatchState: "all_complete",
        rankingStatus: "published",
        leadingTeams: [{ rank: 1 }, { rank: 2 }],
      });
      await db.match.update({
        where: { key: nextMatch },
        data: { status: "IN_PROGRESS", actualTime: new Date() },
      });
      const observed = await call(homePath, "GET", undefined, owner);
      expect(observed.body.data.currentMatch).toMatchObject({
        reason: "observed_live",
        match: { label: "Q2", status: "in_progress" },
      });
      expect(
        (await call(homePath + "?" + permitted, "GET", undefined, headers))
          .response.status,
      ).toBe(403);
      await db.match.update({
        where: { key: nextMatch },
        data: { status: "COMPLETED" },
      });

      const alliancePath = "/events/" + event.eventId + "/alliances";
      const unknown = await call(alliancePath, "GET", undefined, headers);
      expect(unknown.response.status).toBe(200);
      expect(unknown.body.data.selectionStatus).toBe("unknown");
      await db.tournament.update({
        where: { key: eventKey },
        data: {
          allianceSelections: [{ teams: [teamNumbers[0]], backup: null }],
        },
      });
      const selection = await call(alliancePath, "GET", undefined, headers);
      expect(selection.body.data.selectionStatus).toBe("in_progress");
      expect(selection.body.data.items[0].members[0]).toMatchObject({
        role: "captain",
        participant: { team: { teamNumber: teamNumbers[0] } },
      });
      expect(
        (
          await call(alliancePath, "GET", undefined, {
            ...headers,
            "If-None-Match": selection.response.headers.get("etag")!,
          })
        ).response.status,
      ).toBe(304);

      await redis.del(
        namespace + ":rate:" + digest("read:" + fresh.body.data.user.id),
      );
      const favoritePath =
        "/team/" + roster.body.data.items[0].team.teamId + "/favorite";
      const initial = await call(favoritePath, "GET", undefined, headers);
      expect(initial.response.status).toBe(200);
      expect(initial.body.data).toMatchObject({
        isFavorite: false,
        revision: "0",
      });
      const base = initial.response.headers.get("etag")!;
      forbidSQL = true;
      try {
        expect(
          (
            await call(favoritePath, "GET", undefined, {
              ...headers,
              "If-None-Match": base,
            })
          ).response.status,
        ).toBe(304);
      } finally {
        forbidSQL = false;
      }
      const command = {
        ...headers,
        "If-Match": base,
        "Idempotency-Key": crypto.randomUUID(),
      };
      const saved = await call(
        favoritePath,
        "PUT",
        { isFavorite: true },
        command,
      );
      expect(saved.response.status).toBe(200);
      expect(saved.body.data).toMatchObject({
        isFavorite: true,
        revision: "1",
      });
      const replay = await call(
        favoritePath,
        "PUT",
        { isFavorite: true },
        command,
      );
      expect(replay.response.headers.get("Idempotency-Replayed")).toBe("true");
      expect(replay.body).toEqual(saved.body);
      const conflict = await call(
        favoritePath,
        "PUT",
        { isFavorite: false },
        {
          ...command,
          "Idempotency-Key": crypto.randomUUID(),
        },
      );
      expect(conflict.response.status).toBe(412);
      const noop = await call(
        favoritePath,
        "PUT",
        { isFavorite: true },
        {
          ...command,
          "If-Match": saved.response.headers.get("etag")!,
          "Idempotency-Key": crypto.randomUUID(),
        },
      );
      expect(noop.response.headers.get("etag")).toBe(
        saved.response.headers.get("etag"),
      );
      const personal = await call(
        favoritePath,
        "GET",
        undefined,
        sessions[1].headers,
      );
      expect(personal.body.data).toMatchObject({
        isFavorite: false,
        revision: "0",
      });
      const refreshed = await call(favoritePath, "GET", undefined, headers);
      expect(refreshed.body).toEqual(saved.body);

      const later = await call(
        rosterPath + "&cursor=" + roster.body.data.nextCursor,
        "GET",
        undefined,
        headers,
      );
      expect(later.body.data.items[0].team.teamNumber).toBe(teamNumbers[1]);
      const unchanged = await call(rosterPath, "GET", undefined, {
        ...headers,
        "If-None-Match": roster.response.headers.get("etag")!,
      });
      expect(unchanged.response.status).toBe(304);
      // An event-local build changes both projections even without changing the roster.
      const build = await db.eventRobotBuild.create({
        data: {
          tournamentKey: eventKey,
          teamNumber: teamNumbers[0],
          providerParticipantKey: `frc${teamNumbers[1]}B`,
          parentTeamNumber: teamNumbers[1],
          variant: "B",
          displayName: `${teamNumbers[1]}B`,
        },
      });
      await redis.del(
        namespace + ":rate:" + digest("read:" + fresh.body.data.user.id),
      );
      const aliasedRoster = await call(rosterPath, "GET", undefined, headers);
      expect(aliasedRoster.response.status).toBe(200);
      expect(aliasedRoster.body.data.items[0].robotBuildId).toBe(build.id);
      expect(aliasedRoster.body.data.rosterRevision).not.toBe(
        roster.body.data.rosterRevision,
      );
      const aliasedSchedule = await call(
        eventSchedulePath + "?limit=1",
        "GET",
        undefined,
        headers,
      );
      expect(aliasedSchedule.response.status).toBe(200);
      expect(aliasedSchedule.body.data.filterOptions.rosterRevision).toBe(
        aliasedRoster.body.data.rosterRevision,
      );
      expect(
        (
          await call(
            rosterPath + "&cursor=" + roster.body.data.nextCursor,
            "GET",
            undefined,
            headers,
          )
        ).response.status,
      ).toBe(409);
      await db.eventRobotBuild.delete({ where: { id: build.id } });
      await db.teamTournament.deleteMany({
        where: { tournamentKey: eventKey, teamNumber: teamNumbers[1] },
      });
      expect(
        (
          await call(
            rosterPath + "&cursor=" + roster.body.data.nextCursor,
            "GET",
            undefined,
            headers,
          )
        ).response.status,
      ).toBe(409);
    }
    redis.disconnect();
    expect(
      (await call("/auth/bootstrap", "GET", undefined, sessions[1].headers))
        .response.status,
    ).toBe(503);
    await redis.connect();
  } finally {
    forbidSQL = false;
    await combined.stop(true);
    const identities = await db.appIdentity.findMany({
      where: { subject: { in: subjects }, issuer },
      select: { id: true },
    });
    const identityIds = identities.map((item) => item.id);
    const contacts = await db.appAudit.findMany({
      where: { actorId: { in: identityIds }, operationId: "contact.create" },
      select: { resourceId: true },
    });
    await db.apiOutbox.deleteMany({
      where: {
        dedupeKey: {
          in: contacts.map(({ resourceId }) => "app-contact:" + resourceId),
        },
      },
    });
    await db.apiOutbox.deleteMany({
      where: {
        kind: "email.team-code-request",
        OR: teamNumbers.map((number) => ({
          payload: { path: ["teamNumber"], equals: number },
        })),
      },
    });
    await db.appAudit.deleteMany({ where: { actorId: { in: identityIds } } });
    const workspaces = await db.appWorkspace.findMany({
      where: { legacyTeamNumber: { in: teamNumbers } },
      select: { id: true },
    });
    await db.appReceipt.deleteMany({
      where: {
        OR: [
          { principalId: { in: identityIds } },
          { key: { in: registrationKeys } },
        ],
      },
    });
    const intents = await db.appAuthorizationIntent.findMany({
      where: { principalId: { in: identityIds } },
      select: { id: true },
    });
    await db.appAuthorizationIntent.deleteMany({
      where: { principalId: { in: identityIds } },
    });
    const sessionRows = await db.appSession.findMany({
      where: { identityId: { in: identityIds } },
      select: { id: true },
    });
    const memberships = await db.appMembership.findMany({
      where: { identityId: { in: identityIds } },
      select: { id: true },
    });
    const fixtureEvents = await db.appResourceMapping.findMany({
      where: { kind: "event", legacyKey: eventKey },
      select: { id: true },
    });
    const fixtureReports = await db.gameReport.findMany({
      where: { teamMatchData: { tournamentKey: eventKey } },
      select: { uuid: true },
    });
    const fixtureReportIds = fixtureReports.map((row) => row.uuid);
    await db.appResourceMapping.deleteMany({
      where: { id: { in: fixtureReportIds }, kind: "report" },
    });
    await db.appOutbox.deleteMany({
      where: {
        OR: [
          {
            aggregateId: {
              in: [
                ...sessionRows.map((item) => item.id),
                ...intents.map((item) => item.id),
                ...memberships.map((item) => item.id),
                ...fixtureReportIds,
                ...fixtureReportIds.flatMap((reportId) =>
                  identityIds.map((identityId) => reportId + ":" + identityId),
                ),
              ],
            },
          },
          ...identityIds.map((id) => ({
            aggregateId: { startsWith: `${id}:` },
          })),
          ...workspaces.flatMap((workspace) =>
            fixtureEvents.map((event) => ({
              aggregateId: workspace.id + ":" + event.id,
            })),
          ),
        ],
      },
    });
    await db.appAuthChallenge.deleteMany({
      where: { id: { in: challengeIds } },
    });
    await db.appSession.deleteMany({
      where: { identityId: { in: identityIds } },
    });
    await db.appPreferences.deleteMany({
      where: { identityId: { in: identityIds } },
    });
    await db.appMembership.deleteMany({
      where: { identityId: { in: identityIds } },
    });
    await db.appIdentity.deleteMany({ where: { id: { in: identityIds } } });
    await db.appWorkspace.deleteMany({
      where: { id: { in: workspaces.map((item) => item.id) } },
    });
    await db.user.deleteMany({ where: { id: { in: subjects } } });
    await db.registeredTeam.deleteMany({
      where: { number: { in: teamNumbers } },
    });
    await db.tournament.deleteMany({ where: { key: eventKey } });
    await db.team.deleteMany({
      where: { number: { in: [...teamNumbers, ...extraTeams] } },
    });
    await db.appResourceMapping.deleteMany({
      where: {
        OR: [
          { kind: "team", legacyKey: { in: teamNumbers.map(String) } },
          { kind: "event", legacyKey: eventKey },
          { kind: "match", legacyKey: { startsWith: eventKey + "_" } },
          { kind: "alliance", legacyKey: JSON.stringify([eventKey, 1]) },
          {
            kind: "participant",
            legacyKey: {
              in: teamNumbers.map((number) =>
                JSON.stringify([eventKey, String(number)]),
              ),
            },
          },
        ],
      },
    });
    let cursor = "0";
    do {
      const result = await redis.scan(
        cursor,
        "MATCH",
        `${namespace}:*`,
        "COUNT",
        100,
      );
      cursor = result[0];
      if (result[1].length) await redis.del(...result[1]);
    } while (cursor !== "0");
    await redis.quit();
    await raw.$disconnect();
  }
}, 30000);
