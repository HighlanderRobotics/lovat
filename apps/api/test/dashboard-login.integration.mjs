import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { createPilot } from "../dist/auth-pilot.js";
import { pilotSessions } from "../dist/pilot-sessions.js";
import { loginRoute } from "../dist/pilot-login.js";

function memory() {
  const store = new Map();
  return {
    put: async (k, v) => store.set(k, v),
    take: async (k) => {
      const value = store.get(k);
      store.delete(k);
      return value ?? null;
    },
  };
}
const base = "https://sandbox.invalid",
  issuer = "https://issuer.invalid/",
  origin = "https://web.invalid",
  limiter = { consume: async () => true };
const post = (path, body) =>
  new Request(base + "/api/auth/dashboard/" + path, {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
for (const provider of ["google", "apple"])
  test(
    provider + " callbacks only exchange once with the original verifier",
    async () => {
      const store = memory(),
        verifier = "b".repeat(64),
        challenge = createHash("sha256").update(verifier).digest("hex");
      const oauth =
        provider === "apple"
          ? "https://appleid.apple.com"
          : "https://accounts.google.com";
      const send = (req) =>
        loginRoute(
          req,
          "127.0.0.1",
          base,
          {
            sessions: { issue: async (id) => ({ id }) },
            store,
            origins: [origin],
          },
          limiter,
          {
            handle: async (request) =>
              request.url.endsWith("/social")
                ? Response.json({ url: oauth + "/authorize?state=demo" })
                : request.method === "POST"
                  ? Response.redirect(request.url + "?state=demo", 302)
                  : new Response(null, {
                      status: 302,
                      headers: {
                        "set-cookie": "session=fixture",
                        location: base + "/api/auth/confirmed",
                      },
                    }),
            sessionId: async (h) =>
              h.get("cookie") === "session=fixture" ? "verified" : undefined,
          },
        );
      async function redirect() {
        const query = new URLSearchParams({
          provider,
          platform: "web",
          state: "a".repeat(32),
          origin,
          challenge,
        });
        assert.equal(
          (await send(new Request(base + "/api/auth/dashboard/start?" + query)))
            .status,
          303,
        );
        const callback = base + "/api/auth/callback/" + provider;
        let response = await send(
          provider === "apple"
            ? new Request(callback, {
                method: "POST",
                body: new URLSearchParams({ state: "demo" }),
                headers: { origin: oauth },
              })
            : new Request(callback + "?state=demo"),
        );
        assert.equal(response.status, 303);
        if (provider === "apple") {
          assert.equal(
            response.headers.get("location"),
            callback + "?state=demo",
          );
          response = await send(new Request(response.headers.get("location")));
          assert.equal(response.status, 303);
        }
        const url = new URL(response.headers.get("location"));
        assert.equal(url.origin, origin);
        return new URLSearchParams(url.hash.slice(1)).get("lovatCode");
      }
      const code = await redirect();
      assert.equal(
        (await send(post("exchange", { code, verifier }))).status,
        200,
      );
      assert.equal(
        (await send(post("exchange", { code, verifier }))).status,
        401,
      );
      assert.equal(
        (
          await send(
            post("exchange", {
              code: await redirect(),
              verifier: "c".repeat(64),
            }),
          )
        ).status,
        401,
      );
    },
  );
test(
  "verified email login binds the staged profile and revokes both sessions",
  { skip: process.env.LOVAT_DB_TEST !== "1" },
  async () => {
    const { createDb } = await import("@lovat/db");
    const db = createDb(process.env.DATABASE_URL);
    const id = randomUUID(),
      subject = "auth0|" + id,
      email = id + "@example.org",
      password = randomUUID(),
      key = randomUUID() + randomUUID();
    try {
      await db.user.create({
        data: { id: subject, email, emailVerified: true },
      });
      await db.authUser.create({
        data: {
          id,
          name: "Pilot",
          email,
          emailVerified: true,
          accounts: {
            create: [
              { id: randomUUID(), providerId: "auth0", accountId: subject },
              {
                id: randomUUID(),
                providerId: "credential",
                accountId: id,
                password: await hashPassword(password),
              },
            ],
          },
        },
      });
      const identity = await db.appIdentity.create({
        data: {
          issuer,
          subject,
          legacyUserId: subject,
          displayName: "Preserved",
          email,
          emailVerified: true,
          authUserId: id,
        },
      });
      const sessions = pilotSessions(db, issuer, key);
      const handle = createPilot(
        db,
        {
          LOVAT_AUTH_PILOT: "1",
          RAILWAY_ENVIRONMENT_NAME: "staging",
          BETTER_AUTH_URL: base,
          AUTH0_PILOT_ISSUER: issuer,
          BETTER_AUTH_SECRET: key,
          AUTH0_PILOT_CLIENT_ID: "sandbox",
          AUTH0_PILOT_CLIENT_SECRET: "fixture",
        },
        limiter,
        { sessions, store: memory(), origins: [origin] },
      );
      const login = async (password) =>
        handle(
          post("email", { email, password, platform: "web" }),
          "127.0.0.1",
        );
      assert.equal((await login("incorrect-password")).status, 401);
      const res = await login(password);
      assert.equal(res.status, 200);
      const result = await res.json();
      assert.equal(result.profileId, subject);
      const proof = await sessions.resolve(result.accessToken);
      assert.equal(proof.subject, subject);
      assert.equal(
        await db.appSession.count({ where: { identityId: identity.id } }),
        1,
      );
      await handle(post("logout", { token: result.accessToken }), "127.0.0.1");
      assert.equal(await sessions.resolve(result.accessToken), null);
    } finally {
      await db.appSession.deleteMany({
        where: { identity: { authUserId: id } },
      });
      await db.appIdentity.deleteMany({ where: { authUserId: id } });
      await db.authUser.deleteMany({ where: { id } });
      await db.user.deleteMany({ where: { id: subject } });
      await db.$disconnect();
    }
  },
);
