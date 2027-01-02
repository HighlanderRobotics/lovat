import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createPilot,
  pilotConfig,
  mappedIdentity,
} from "../dist/auth-pilot.js";
const env = {
  LOVAT_AUTH_PILOT: "1",
  RAILWAY_ENVIRONMENT_NAME: "staging",
  BETTER_AUTH_URL: "https://sandbox.invalid",
  AUTH0_PILOT_ISSUER: "https://tenant.invalid/",
  BETTER_AUTH_SECRET: "test-only-1559d43c-d8e4-4d61-91f9-7e8485431310",
  AUTH0_PILOT_CLIENT_ID: "sandbox",
  AUTH0_PILOT_CLIENT_SECRET: "fixture",
};
test("enrollment pilot rejects live or incomplete settings", () => {
  for (const change of [
    { LOVAT_AUTH_PILOT: "0" },
    { RAILWAY_ENVIRONMENT_NAME: "production" },
    { BETTER_AUTH_URL: "https://api.lovat.app" },
    { AUTH0_PILOT_ISSUER: "https://lovat.us.auth0.com/" },
    { BETTER_AUTH_SECRET: "short" },
    { AUTH0_PILOT_CLIENT_SECRET: "" },
  ])
    assert.throws(() => pilotConfig({ ...env, ...change }));
});
test("mapping requires the staged user, exact issuer, subject and unswitched identity", async () => {
  const fixture = {
    id: "app",
    subject: "auth0|a",
    issuer: env.AUTH0_PILOT_ISSUER,
    authSwitchedAt: null,
    legacyUserId: "auth0|a",
  };
  const resolve = (row, account = "user") =>
    mappedIdentity(
      {
        appIdentity: { findUnique: async () => row },
        authAccount: {
          findUnique: async ({ where }) => {
            assert.deepEqual(where.providerId_accountId, {
              providerId: "auth0",
              accountId: "auth0|a",
            });
            return { userId: account };
          },
        },
      },
      env.AUTH0_PILOT_ISSUER,
      "user",
    );
  assert.equal(await resolve(fixture), "app");
  for (const change of [
    { issuer: "https://foreign.invalid/" },
    { authSwitchedAt: new Date() },
    { legacyUserId: "other" },
  ])
    assert.equal(await resolve({ ...fixture, ...change }), null);
  assert.equal(await resolve(null), null);
  assert.equal(await resolve(fixture, "other"), null);
});
test("only sandbox enrollment operations can reach Better Auth", async () => {
  const handle = createPilot({}, env, { consume: async () => false });
  const get = (path, init) =>
    handle(
      new Request(env.BETTER_AUTH_URL + "/api/auth/" + path, init),
      "127.0.0.1",
    );
  assert.equal((await get("pilot")).status, 200);
  assert.equal((await get("confirmed")).status, 401);
  assert.equal(
    (await get("pilot", { headers: { authorization: "Bearer mixed" } })).status,
    403,
  );
  assert.equal((await get("start", { method: "POST" })).status, 403);
  const post = { method: "POST", headers: { origin: env.BETTER_AUTH_URL } };
  for (const path of [
    "sign-up/email",
    "sign-in/social",
    "link-social",
    "request-password-reset",
    "delete-user",
  ])
    assert.equal((await get(path, post)).status, 404);
  assert.equal((await get("start", post)).status, 429);
});
