import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { createApi } from "../dist/app.js";
import { createServices } from "../dist/services/index.js";
import { configuredAccountLink } from "../dist/services/accountLink.js";

const base = "https://api.fixture.invalid";
const path = "/v1/account-link/google";
const issuer = "https://identity.fixture.invalid/";
const clientId = "link-client";
const primary = "auth0|original";
const secondary = "google-oauth2|google-subject";
const email = "existing@example.invalid";
const cookieName = "__Host-lovat-account-link";
const sha = (value) => createHash("sha256").update(value).digest("base64url");

async function fixture({
  secondaryEmail = email,
  verified = true,
  secondarySubject = secondary,
  secondaryInDb = false,
  appIdentity = false,
  badNonce = false,
  badScope = false,
  oldAuth = false,
  wrongAudience = false,
  providerReject = false,
  ambiguousSuccess = false,
  disabled = false,
} = {}) {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = {
    ...(await exportJWK(publicKey)),
    kid: "fixture",
    alg: "RS256",
    use: "sig",
  };
  let authorization = new Map();
  let links = [];
  let tokens = [];
  const stored = new Map();
  const state = {
    async put(key, value, ttl) {
      assert.equal(ttl, 300);
      assert.equal(value.includes("code_verifier"), false);
      assert.equal(value.includes(email), false);
      assert.equal(value.includes("auth0|original"), false);
      stored.set(key, value);
    },
    async take(key) {
      const result = stored.get(key);
      stored.delete(key);
      return result ?? null;
    },
  };
  const sign = (subject, aud, claims) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: "fixture" })
      .setSubject(subject)
      .setIssuer(issuer)
      .setAudience(aud)
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(privateKey);
  const management = issuer + "api/v2/";
  const fetcher = async (url, init) => {
    url = new URL(url);
    if (url.href === issuer + ".well-known/jwks.json")
      return Response.json({ keys: [jwk] });
    if (url.href === issuer + "oauth/token") {
      assert.equal(init.redirect, "error");
      const form = new URLSearchParams(init.body);
      const auth = authorization.get(form.get("code"));
      assert(auth, "fixture code known");
      authorization.delete(form.get("code"));
      assert.equal(form.get("client_id"), clientId);
      assert.equal(form.get("redirect_uri"), base + path + "/callback");
      assert.equal(
        sha(form.get("code_verifier")),
        auth.searchParams.get("code_challenge"),
      );
      assert.equal(auth.searchParams.get("max_age"), "0");
      assert.equal(auth.searchParams.get("prompt"), "login");
      const isPrimary =
        auth.searchParams.get("connection") ===
        "Username-Password-Authentication";
      const subject = isPrimary ? primary : secondarySubject;
      const id_token = await sign(
        subject,
        !isPrimary && wrongAudience ? "wrong-client" : clientId,
        {
          nonce:
            !isPrimary && badNonce
              ? randomBytes(32).toString("base64url")
              : auth.searchParams.get("nonce"),
          auth_time:
            Math.floor(Date.now() / 1000) - (!isPrimary && oldAuth ? 600 : 0),
          email: isPrimary ? email : secondaryEmail,
          email_verified: isPrimary ? false : verified,
        },
      );
      const access_token = isPrimary
        ? await sign(primary, management, {
            azp: clientId,
            scope: badScope ? "update:users" : "update:current_user_identities",
          })
        : "opaque-secondary-access";
      tokens.push({ id_token, access_token });
      return Response.json({ id_token, access_token });
    }
    assert.equal(
      url.href,
      management + "users/" + encodeURIComponent(primary) + "/identities",
    );
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "error");
    assert.equal(
      init.headers.Authorization,
      "Bearer " + tokens[0].access_token,
    );
    assert.deepEqual(JSON.parse(init.body), { link_with: tokens[1].id_token });
    links.push(url.href);
    return providerReject
      ? new Response("{}", { status: 400 })
      : Response.json(
          ambiguousSuccess
            ? []
            : [
                { provider: "auth0", user_id: "original" },
                { provider: "google-oauth2", user_id: "google-subject" },
              ],
        );
  };
  const db = {
    user: {
      findUnique: async ({ where }) =>
        where.id === primary
          ? { email }
          : where.id === secondary && secondaryInDb
            ? { id: secondary }
            : null,
    },
    appIdentity: {
      findFirst: async () => (appIdentity ? { id: "independent" } : null),
    },
  };
  const router = createServices({
    baseUrl: base,
    commit: "test",
    analyze: async () => ({}),
    accountLink: disabled
      ? undefined
      : {
          baseUrl: base,
          issuer,
          clientId,
          state,
          stateEncryptionKey: randomBytes(32),
          fetcher,
        },
  });
  const authenticate = async () =>
    assert.fail("Hosted flow must not use unverified dashboard credentials");
  const { app } = createApi({
    repository: {},
    authenticate,
    ready: async () => true,
    origins: [base],
    services: { router, db, authenticate },
  });
  function call(suffix, options = {}) {
    return app.fetch(new Request(base + path + suffix, options));
  }
  let browser;
  async function start() {
    const response = await call("/start", {
      method: "POST",
      headers: { origin: base },
    });
    assert.equal(response.status, 303);
    const set = response.headers.get("set-cookie");
    assert.match(set, /HttpOnly; Secure; SameSite=Lax/);
    browser = set.split(";")[0];
    const url = new URL(response.headers.get("Location"));
    assert.equal(url.origin, new URL(issuer).origin);
    assert.equal(
      url.searchParams.get("connection"),
      "Username-Password-Authentication",
    );
    assert.equal(url.searchParams.get("audience"), management);
    assert.equal(
      url.searchParams.get("scope").includes("update:current_user_identities"),
      true,
    );
    return url;
  }
  async function returnFrom(url, cookie = browser) {
    const code = randomBytes(16).toString("hex");
    authorization.set(code, url);
    const suffix =
      "/callback?" +
      new URLSearchParams({ code, state: url.searchParams.get("state") });
    const result = await call(suffix, { headers: { cookie } });
    return { result, suffix };
  }
  async function primaryThenGoogle() {
    const p = await start();
    const { result } = await returnFrom(p);
    assert.equal(result.status, 303);
    const google = new URL(result.headers.get("location"));
    assert.equal(google.searchParams.get("connection"), "google-oauth2");
    assert.equal(google.searchParams.has("audience"), false);
    return returnFrom(google);
  }
  async function confirm(result, overrideOrigin = base) {
    const text = await result.text();
    const [, state] = /name="state" value="([A-Za-z0-9_-]+)"/.exec(text);
    const init = {
      method: "POST",
      headers: {
        origin: overrideOrigin,
        cookie: browser,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: "state=" + state,
    };
    return { response: await call("/confirm", init), init };
  }
  return {
    call,
    start,
    returnFrom,
    primaryThenGoogle,
    confirm,
    links,
    stored,
    tokens,
  };
}

test("linking is disabled by default and shared production tenant is blocked in staging", async () => {
  const env = {
    LOVAT_ACCOUNT_LINK_ENABLED: "1",
    LOVAT_ACCOUNT_LINK_CLIENT_ID: clientId,
    LOVAT_ACCOUNT_LINK_STATE_KEY: randomBytes(32).toString("base64url"),
    LOVAT_ACCOUNT_LINK_BASE_URL: "https://api.lovat.app",
    RAILWAY_ENVIRONMENT_NAME: "staging",
  };
  assert.equal(
    configuredAccountLink(env, "https://lovat.us.auth0.com/", {}),
    undefined,
  );
  assert(
    configuredAccountLink(
      { ...env, RAILWAY_ENVIRONMENT_NAME: "production" },
      "https://lovat.us.auth0.com/",
      {},
    ),
  );
  assert.equal(
    configuredAccountLink(
      { ...env, LOVAT_ACCOUNT_LINK_ENABLED: "0" },
      issuer,
      {},
    ),
    undefined,
  );
  const f = await fixture({ disabled: true });
  assert.equal((await f.call("")).status, 503);
  assert.equal(f.links.length, 0);
});

test("both fresh OAuth logins, browser-bound one-use state, explicit confirmation, and no local identity mutation", async () => {
  const f = await fixture();
  const landing = await f.call("");
  assert.equal(landing.status, 200);
  assert.match(
    landing.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.equal(landing.headers.get("referrer-policy"), "no-referrer");
  assert.equal((await f.call("/start", { method: "POST" })).status, 400);
  const p = await f.start();
  const wrong = await f.returnFrom(
    p,
    cookieName + "=" + randomBytes(32).toString("base64url"),
  );
  assert.equal(wrong.result.status, 400);
  const { result: primaryResult, suffix } = await f.returnFrom(p);
  assert.equal(primaryResult.status, 303);
  assert.equal((await f.call(suffix)).status, 400);
  const { result } = await f.returnFrom(
    new URL(primaryResult.headers.get("location")),
  );
  assert.equal(result.status, 200);
  assert.equal(f.links.length, 0);
  const { response, init } = await f.confirm(result);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Google linked/);
  assert.equal(f.links.length, 1);
  const replay = await f.call("/confirm", init);
  assert.equal(replay.status, 400);
  assert.equal(f.links.length, 1);
});

for (const [name, options] of [
  ["different Google email", { secondaryEmail: "other@example.invalid" }],
  ["unverified Google email", { verified: false }],
  ["existing legacy Google account", { secondaryInDb: true }],
  ["existing v2 Google identity", { appIdentity: true }],
  ["mismatched nonce", { badNonce: true }],
  ["stale authentication", { oldAuth: true }],
  ["wrong audience", { wrongAudience: true }],
])
  test("rejects " + name + " without linking", async () => {
    const f = await fixture(options);
    const { result } = await f.primaryThenGoogle();
    assert.equal(result.status, 400);
    assert.equal(f.links.length, 0);
  });
test("does not request broad account management authorization", async () => {
  const f = await fixture({ badScope: true });
  assert.equal((await f.returnFrom(await f.start())).result.status, 400);
  assert.equal(f.links.length, 0);
});
test("does not repeat a link for an already linked identity", async () => {
  const f = await fixture({ secondarySubject: primary });
  const { result } = await f.primaryThenGoogle();
  assert.equal(result.status, 200);
  assert.match(await result.text(), /already linked/);
  assert.equal(f.links.length, 0);
});
test("provider failure does not report success", async () => {
  const f = await fixture({ providerReject: true });
  const { result } = await f.primaryThenGoogle();
  const { response } = await f.confirm(result);
  assert.equal(response.status, 502);
  assert.match(await response.text(), /not confirmed/);
});
test("foreign origin cannot submit a link", async () => {
  const f = await fixture();
  const { result } = await f.primaryThenGoogle();
  const { response } = await f.confirm(result, "https://third-party.invalid");
  assert.equal(response.status, 403);
  assert.equal(f.links.length, 0);
});

test("unexpected provider success response is not confirmation", async () => {
  const f = await fixture({ ambiguousSuccess: true });
  const { result } = await f.primaryThenGoogle();
  const { response } = await f.confirm(result);
  assert.equal(response.status, 502);
});
