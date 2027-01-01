import {
  createHash,
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { createRemoteJWKSet, customFetch, jwtVerify } from "jose";
import { z } from "zod";
import { type Context, Reply, type ServiceRouter } from "../http/router.js";
import type { OAuthState } from "./slack.js";

const path = "/v1/account-link/google";
const cookieName = "__Host-lovat-account-link";
const ttl = 300;
const random = () => randomBytes(32).toString("base64url");
const digest = (value: string) =>
  createHash("sha256").update(value).digest("base64url");
const secret = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const account = z.object({
  subject: z.string().min(1).max(256),
  email: z.email(),
  authenticatedAt: z.number().int(),
});
const record = z.discriminatedUnion("stage", [
  z.object({
    stage: z.literal("primary"),
    nonce: secret,
    verifier: secret,
    issued: z.number(),
  }),
  z.object({
    stage: z.literal("google"),
    nonce: secret,
    verifier: secret,
    issued: z.number(),
    primary: account,
    access: z.string(),
  }),
  z.object({
    stage: z.literal("confirm"),
    primary: account,
    secondary: account,
    access: z.string(),
    target: z.string(),
  }),
]);
type Record = z.infer<typeof record>;
type Account = z.infer<typeof account>;

export interface AccountLinkOptions {
  issuer: string;
  clientId: string;
  baseUrl: string;
  state: OAuthState;
  stateEncryptionKey: Uint8Array;
  databaseConnection?: string;
  fetcher?: typeof fetch;
}

function httpsOrigin(value: string) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  )
    throw new Error("Account linking requires an explicit HTTPS origin");
  return url;
}

/**
 * The staging API currently shares production's Auth0 tenant. Do not enable
 * account-link mutations there: Auth0 linking is global, not per Lovat DB.
 */
export function configuredAccountLink(
  env: NodeJS.ProcessEnv,
  issuer: string,
  state: OAuthState,
): AccountLinkOptions | undefined {
  if (env.LOVAT_ACCOUNT_LINK_ENABLED !== "1") return undefined;
  const clientId = env.LOVAT_ACCOUNT_LINK_CLIENT_ID;
  const baseUrl = env.LOVAT_ACCOUNT_LINK_BASE_URL;
  const stateKey = env.LOVAT_ACCOUNT_LINK_STATE_KEY;
  if (
    !clientId ||
    !baseUrl ||
    !/^[A-Za-z0-9_-]+$/.test(clientId) ||
    !stateKey ||
    !secret.safeParse(stateKey).success
  )
    return undefined;
  try {
    const provider = httpsOrigin(issuer);
    const base = httpsOrigin(baseUrl);
    if (
      (provider.hostname === "lovat.us.auth0.com" &&
        (env.RAILWAY_ENVIRONMENT_NAME !== "production" ||
          base.origin !== "https://api.lovat.app")) ||
      (base.origin === "https://api.lovat.app" &&
        env.RAILWAY_ENVIRONMENT_NAME !== "production")
    )
      return undefined;
    return {
      issuer: provider.href,
      baseUrl: base.href,
      clientId,
      state,
      stateEncryptionKey: Buffer.from(stateKey, "base64url"),
      databaseConnection: env.LOVAT_ACCOUNT_LINK_DATABASE_CONNECTION,
    };
  } catch {
    return undefined;
  }
}

function escape(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character]!,
  );
}
const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
};
const cookie = (value: string, age = ttl) =>
  `${cookieName}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
function page(title: string, content: string, status = 200, clear = false) {
  return new Reply(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)} | Lovat</title><style>
body{font:16px system-ui,sans-serif;background:#15131a;color:#faf9fb;margin:0;display:grid;min-height:100vh;place-items:center}
main{width:min(420px,calc(100% - 48px));padding:24px;box-sizing:border-box}
h1{font-size:26px;margin:0 0 18px}p{line-height:1.6;color:#dcd9e4}button{background:#7658bf;color:white;font:inherit;border:none;border-radius:8px;padding:12px 18px;cursor:pointer}a{color:#c9b6ff}
</style><main><h1>${escape(title)}</h1>${content}</main></html>`,
    status,
    { ...headers, ...(clear ? { "Set-Cookie": cookie("", 0) } : {}) },
  );
}
const unavailable = () =>
  page(
    "Account linking unavailable",
    "<p>Google account linking is not configured here. Sign in with your original Lovat login.</p>",
    503,
  );
const notConfirmed = () =>
  page(
    "Account link not confirmed",
    "<p>Sign in to Lovat with Google to check the result, or try again from your original account.</p>",
    502,
    true,
  );
const restart = () =>
  page(
    "Could not link account",
    `<p>No Lovat account data was changed. Try again with your existing email/password account and the same Google email.</p><p><a href="${path}">Start over</a></p>`,
    400,
    true,
  );
function cookieFrom(ctx: Context) {
  const found = (ctx.headers.cookie ?? "")
    .split(";")
    .map((v) => v.trim())
    .filter((v) => v.startsWith(cookieName + "="));
  if (found.length !== 1) return undefined;
  const parsed = secret.safeParse(found[0].slice(cookieName.length + 1));
  return parsed.success ? parsed.data : undefined;
}
function stateKey(browser: string, state: string) {
  return "account-link:" + digest(browser + ":" + state);
}
function redirect(location: string, browser?: string) {
  return new Reply("", 303, {
    ...headers,
    Location: location,
    ...(browser ? { "Set-Cookie": cookie(browser) } : {}),
  });
}
function sameEmail(a: string, b: string) {
  return a.toLowerCase() === b.toLowerCase();
}

export function registerAccountLink(
  router: ServiceRouter,
  options?: AccountLinkOptions,
) {
  const issuer = options ? httpsOrigin(options.issuer) : undefined;
  const base = options ? httpsOrigin(options.baseUrl) : undefined;
  const client = options?.clientId;
  const fetcher = options?.fetcher ?? fetch;
  const jwks =
    issuer &&
    createRemoteJWKSet(new URL(".well-known/jwks.json", issuer), {
      timeoutDuration: 3000,
      [customFetch]: fetcher,
    });
  const management = issuer && new URL("api/v2/", issuer).href;
  const callback = base && new URL(path + "/callback", base).href;
  // The Redis state is one-use; encrypt the temporary user-scoped credentials
  // before storage and bind them to their browser/state key.
  function seal(key: string, value: Record) {
    const iv = randomBytes(12);
    const cipher = createCipheriv(
      "aes-256-gcm",
      options!.stateEncryptionKey,
      iv,
    );
    cipher.setAAD(Buffer.from(key));
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(value)),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
      "base64url",
    );
  }
  function unseal(key: string, raw: string) {
    const bytes = Buffer.from(raw, "base64url");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      options!.stateEncryptionKey,
      bytes.subarray(0, 12),
    );
    decipher.setAAD(Buffer.from(key));
    decipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(
      Buffer.concat([
        decipher.update(bytes.subarray(28)),
        decipher.final(),
      ]).toString(),
    );
  }
  async function store(browser: string, value: Record) {
    const state = random();
    const key = stateKey(browser, state);
    await options!.state.put(key, seal(key, value), ttl);
    return state;
  }
  async function take(ctx: Context, state: unknown) {
    const browser = cookieFrom(ctx);
    const parsed = secret.safeParse(state);
    if (!browser || !parsed.success) return undefined;
    const key = stateKey(browser, parsed.data);
    const raw = await options!.state.take(key);
    if (!raw) return undefined;
    const stored = record.safeParse(unseal(key, raw));
    return stored.success ? { browser, value: stored.data } : undefined;
  }
  async function authorize(
    browser: string,
    previous?: { primary: Account; access: string },
  ) {
    const nonce = random(),
      verifier = random(),
      issued = Date.now();
    const state = await store(
      browser,
      previous
        ? { stage: "google", nonce, verifier, issued, ...previous }
        : { stage: "primary", nonce, verifier, issued },
    );
    const url = new URL("authorize", issuer!);
    url.search = new URLSearchParams({
      client_id: client!,
      response_type: "code",
      response_mode: "query",
      redirect_uri: callback!,
      state,
      nonce,
      code_challenge: digest(verifier),
      code_challenge_method: "S256",
      prompt: "login",
      max_age: "0",
      connection: previous
        ? "google-oauth2"
        : (options!.databaseConnection ?? "Username-Password-Authentication"),
      scope: previous
        ? "openid profile email"
        : "openid profile email update:current_user_identities",
      ...(previous ? {} : { audience: management! }),
    }).toString();
    return redirect(url.href, browser);
  }

  async function checkedIdentity(
    token: string,
    challenge: { nonce: string; issued: number },
  ) {
    const { payload } = await jwtVerify(token, jwks!, {
      issuer: issuer!.href,
      audience: client!,
      algorithms: ["RS256"],
      requiredClaims: ["sub", "exp", "iat", "nonce", "auth_time"],
      clockTolerance: 30,
      maxTokenAge: "10m",
    });
    const now = Date.now();
    if (
      payload.nonce !== challenge.nonce ||
      (payload.azp !== undefined && payload.azp !== client) ||
      (Array.isArray(payload.aud) &&
        payload.aud.length > 1 &&
        payload.azp !== client) ||
      typeof payload.auth_time !== "number" ||
      !Number.isSafeInteger(payload.auth_time) ||
      payload.auth_time * 1000 < challenge.issued - 30_000 ||
      payload.auth_time * 1000 > now + 30_000 ||
      now - payload.auth_time * 1000 > (ttl + 30) * 1000
    )
      throw new Error("Invalid proof");
    return {
      ...account.parse({
        subject: payload.sub,
        email: payload.email,
        authenticatedAt: payload.auth_time * 1000,
      }),
      verified: payload.email_verified === true,
    };
  }
  async function exchange(
    code: string,
    challenge: { verifier: string; nonce: string; issued: number },
  ) {
    const result = await fetcher(new URL("oauth/token", issuer!), {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: client!,
        code,
        redirect_uri: callback!,
        code_verifier: challenge.verifier,
      }),
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    if (!result.ok) throw new Error("Authorization exchange failed");
    const tokens = z
      .object({
        id_token: z.string().min(1),
        access_token: z.string().min(1),
      })
      .parse(await result.json());
    return {
      tokens,
      identity: await checkedIdentity(tokens.id_token, challenge),
    };
  }
  async function checkPrimary(ctx: Context, primary: Account, access: string) {
    const { payload } = await jwtVerify(access, jwks!, {
      issuer: issuer!.href,
      audience: management!,
      algorithms: ["RS256"],
      requiredClaims: ["sub", "exp", "iat", "azp"],
      clockTolerance: 30,
      maxTokenAge: "10m",
    });
    if (
      Date.now() - primary.authenticatedAt > 600_000 ||
      payload.sub !== primary.subject ||
      payload.azp !== client ||
      typeof payload.scope !== "string" ||
      !payload.scope.split(" ").includes("update:current_user_identities") ||
      payload.scope.split(" ").includes("update:users")
    )
      throw new Error("Wrong authorization scope");
    const row = await ctx.db.user.findUnique({
      where: { id: primary.subject },
      select: { email: true },
    });
    if (
      !primary.subject.startsWith("auth0|") ||
      !row ||
      !sameEmail(primary.email, row.email)
    )
      throw new Error("Existing account not found");
  }
  async function checkSecondary(
    ctx: Context,
    primary: Account,
    secondary: Account,
  ) {
    if (
      Date.now() - secondary.authenticatedAt > (ttl + 30) * 1000 ||
      !secondary.subject.startsWith("google-oauth2|") ||
      !sameEmail(primary.email, secondary.email)
    )
      throw new Error("Use the same Google email");
    // No merge or reassignment of a separate Lovat account, including v2 data.
    const [legacy, app] = await Promise.all([
      ctx.db.user.findUnique({
        where: { id: secondary.subject },
        select: { id: true },
      }),
      ctx.db.appIdentity.findFirst({
        where: {
          OR: [
            { issuer: issuer!.href, subject: secondary.subject },
            { legacyUserId: secondary.subject },
          ],
        },
        select: { id: true },
      }),
    ]);
    if (legacy || app)
      throw new Error("Google identity already owns a separate Lovat account");
  }
  function sameOrigin(ctx: Context) {
    return ctx.headers.origin === base!.origin;
  }

  router.add("GET", path, "public", async () =>
    options
      ? page(
          "Link Google to Lovat",
          `<p>First sign in with the email and password you already use for Lovat. Then authenticate to Google using the same email. Your existing account, team, and data stay in place.</p><form method="post" action="${path}/start"><button>Continue</button></form>`,
        )
      : unavailable(),
  );
  router.add("POST", path + "/start", "public", async (ctx) => {
    if (!options) return unavailable();
    if (!sameOrigin(ctx)) return restart();
    try {
      return await authorize(random());
    } catch {
      return restart();
    }
  });
  router.add("GET", path + "/callback", "public", async (ctx) => {
    if (!options) return unavailable();
    try {
      const session = await take(ctx, ctx.query.state);
      if (
        !session ||
        session.value.stage === "confirm" ||
        typeof ctx.query.code !== "string" ||
        ctx.query.code.length > 2048 ||
        ctx.query.error
      )
        return restart();
      const { browser, value } = session;
      const { tokens, identity } = await exchange(ctx.query.code, value);
      if (value.stage === "primary") {
        const primary = account.parse(identity);
        await checkPrimary(ctx, primary, tokens.access_token);
        return await authorize(browser, {
          primary,
          access: tokens.access_token,
        });
      }
      // If the Google login already resolves to the original account, no write.
      if (!identity.verified || !sameEmail(value.primary.email, identity.email))
        return restart();
      await checkPrimary(ctx, value.primary, value.access);
      if (identity.subject === value.primary.subject)
        return page(
          "Google is already linked",
          "<p>Return to Lovat and sign in with Google.</p>",
          200,
          true,
        );
      const secondary = account.parse(identity);
      await checkSecondary(ctx, value.primary, secondary);
      const state = await store(browser, {
        stage: "confirm",
        primary: value.primary,
        secondary,
        access: value.access,
        target: tokens.id_token,
      });
      return page(
        "Confirm account link",
        `<p>Connect Google (${escape(secondary.email)}) to your existing Lovat account. This does not merge teams or move any Lovat records.</p><form method="post" action="${path}/confirm"><input type="hidden" name="state" value="${state}"><button>Link Google</button></form><p><a href="${path}">Cancel</a></p>`,
        200,
      );
    } catch {
      return restart();
    }
  });
  router.add("POST", path + "/confirm", "public", async (ctx) => {
    if (!options) return unavailable();
    if (!sameOrigin(ctx)) return restart();
    let submitted = false;
    try {
      const form = z.object({ state: secret }).strict().parse(ctx.body);
      const session = await take(ctx, form.state);
      if (!session || session.value.stage !== "confirm") return restart();
      const { primary, secondary, access, target } = session.value;
      await checkPrimary(ctx, primary, access);
      await checkSecondary(ctx, primary, secondary);
      // The user-scoped Management API token cannot touch any other primary
      // account. Auth0 validates the freshly authenticated secondary ID token.
      submitted = true;
      const response = await fetcher(
        new URL(
          "users/" + encodeURIComponent(primary.subject) + "/identities",
          management!,
        ),
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + access,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ link_with: target }),
          signal: AbortSignal.timeout(5000),
          redirect: "error",
        },
      );
      if (!response.ok) return notConfirmed();
      const identities = z
        .array(z.object({ provider: z.string(), user_id: z.string() }))
        .safeParse(await response.json());
      if (
        !identities.success ||
        !identities.data.some(
          (row) =>
            row.provider === "google-oauth2" &&
            "google-oauth2|" + row.user_id === secondary.subject,
        )
      )
        return notConfirmed();
      return page(
        "Google linked",
        "<p>Return to Dashboard, sign out, then sign in with Google. Your existing Lovat account remains the same.</p>",
        200,
        true,
      );
    } catch {
      return submitted ? notConfirmed() : restart();
    }
  });
}
