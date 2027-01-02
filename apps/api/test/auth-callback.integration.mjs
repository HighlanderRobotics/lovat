import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { createPilot } from "../dist/auth-pilot.js";

test(
  "sandbox OIDC callback confirms the staged subject and ends the test session",
  { skip: process.env.LOVAT_DB_TEST !== "1" },
  async () => {
    const { createDb } = await import("@lovat/db");
    const db = createDb(process.env.DATABASE_URL);
    const id = randomUUID(),
      subject = "auth0|" + id,
      issuer = "https://issuer.invalid/",
      origin = "https://api.invalid",
      email = id + "@example.org";
    const saved = globalThis.fetch;
    const pair = await generateKeyPair("RS256");
    let nonce;
    const key = {
      ...(await exportJWK(pair.publicKey)),
      kid: id,
      alg: "RS256",
      use: "sig",
    };
    try {
      await db.authUser.create({
        data: {
          id,
          name: "Pilot",
          email,
          emailVerified: true,
          accounts: {
            create: {
              id: randomUUID(),
              providerId: "auth0",
              accountId: subject,
            },
          },
        },
      });
      await db.appIdentity.create({
        data: { issuer, subject, displayName: "Preserved", authUserId: id },
      });
      globalThis.fetch = async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input);
        if (url.origin !== new URL(issuer).origin) return saved(input, init);
        switch (url.pathname) {
          case "/.well-known/openid-configuration":
            return Response.json({
              issuer,
              authorization_endpoint: issuer + "authorize",
              token_endpoint: issuer + "token",
              jwks_uri: issuer + "jwks",
              userinfo_endpoint: issuer + "userinfo",
              id_token_signing_alg_values_supported: ["RS256"],
            });
          case "/jwks":
            return Response.json({ keys: [key] });
          case "/token":
            return Response.json({
              token_type: "Bearer",
              access_token: "sandbox",
              expires_in: 300,
              id_token: await new SignJWT({
                email,
                email_verified: true,
                nonce,
                name: "Pilot",
                auth_time: Math.floor(Date.now() / 1000),
              })
                .setProtectedHeader({ alg: "RS256", kid: id })
                .setSubject(subject)
                .setIssuer(issuer)
                .setAudience("sandbox")
                .setIssuedAt()
                .setExpirationTime("5m")
                .sign(pair.privateKey),
            });
          default:
            throw Error("Unexpected provider request");
        }
      };
      const pilot = createPilot(
        db,
        {
          LOVAT_AUTH_PILOT: "1",
          RAILWAY_ENVIRONMENT_NAME: "staging",
          BETTER_AUTH_URL: origin,
          AUTH0_PILOT_ISSUER: issuer,
          BETTER_AUTH_SECRET: randomUUID() + randomUUID(),
          AUTH0_PILOT_CLIENT_ID: "sandbox",
          AUTH0_PILOT_CLIENT_SECRET: "fixture",
        },
        { consume: async () => true },
      );
      const cookies = new Map();
      const visit = async (path, method = "GET") => {
        const headers = new Headers();
        if (method === "POST") headers.set("Origin", origin);
        if (cookies.size)
          headers.set("Cookie", [...cookies.values()].join("; "));
        const res = await pilot(
          new Request(origin + "/api/auth/" + path, { headers, method }),
          "127.0.0.1",
        );
        for (const c of res.headers.getSetCookie())
          cookies.set(c.split("=")[0], c.split(";")[0]);
        return res;
      };
      const start = await visit("start", "POST");
      assert.equal(start.status, 303);
      const params = new URL(start.headers.get("location")).searchParams;
      nonce = params.get("nonce");
      assert.ok(nonce);
      assert.equal(params.get("code_challenge_method"), "S256");
      const callback =
        "callback/auth0?" +
        new URLSearchParams({
          state: params.get("state"),
          code: "fixture",
          iss: issuer,
        });
      assert.equal((await visit(callback)).status, 303);
      assert.equal((await visit("confirmed")).status, 200);
      assert.equal(await db.authSession.count({ where: { userId: id } }), 1);
      assert.equal(
        await db.appSession.count({ where: { identity: { authUserId: id } } }),
        0,
      );
      assert.equal((await visit("sign-out", "POST")).status, 303);
      assert.equal((await visit("confirmed")).status, 401);
      assert.equal(await db.authSession.count({ where: { userId: id } }), 0);
    } finally {
      globalThis.fetch = saved;
      await db.appIdentity.deleteMany({ where: { authUserId: id } });
      await db.authUser.deleteMany({ where: { id } });
      await db.$disconnect();
    }
  },
);
