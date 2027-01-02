import { loginRoute, type LoginOptions } from "./pilot-login.js";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { genericOAuth } from "better-auth/plugins";
import type { PrismaClient } from "@lovat/db";
import type { RateLimiter } from "./identity.js";

function required(env: NodeJS.ProcessEnv, key: string) {
  const value = env[key]?.trim();
  if (!value) throw new Error("Missing " + key);
  return value;
}

export function pilotConfig(env: NodeJS.ProcessEnv) {
  if (
    env.LOVAT_AUTH_PILOT !== "1" ||
    env.RAILWAY_ENVIRONMENT_NAME !== "staging"
  )
    throw new Error("Auth pilot requires staging");
  const baseURL = required(env, "BETTER_AUTH_URL");
  const issuer = required(env, "AUTH0_PILOT_ISSUER");
  const secret = required(env, "BETTER_AUTH_SECRET");
  if (
    secret.length < 32 ||
    new URL(baseURL).origin !== baseURL ||
    !baseURL.startsWith("https://") ||
    new URL(issuer).origin + "/" !== issuer ||
    !issuer.startsWith("https://") ||
    new URL(issuer).hostname.replace(/\.$/, "") === "lovat.us.auth0.com" ||
    new URL(baseURL).hostname.replace(/\.$/, "") === "api.lovat.app"
  )
    throw new Error("Invalid sandbox auth settings");
  return {
    baseURL,
    issuer,
    secret,
    clientId: required(env, "AUTH0_PILOT_CLIENT_ID"),
    clientSecret: required(env, "AUTH0_PILOT_CLIENT_SECRET"),
  };
}

export async function mappedIdentity(
  db: PrismaClient,
  issuer: string,
  userId: string,
) {
  const identity = await db.appIdentity.findUnique({
    where: { authUserId: userId },
    select: {
      id: true,
      issuer: true,
      subject: true,
      authSwitchedAt: true,
      legacyUserId: true,
    },
  });
  if (
    !identity ||
    identity.issuer !== issuer ||
    identity.authSwitchedAt !== null ||
    !identity.subject ||
    (identity.legacyUserId !== null &&
      identity.legacyUserId !== identity.subject)
  )
    return null;
  const link = await db.authAccount.findUnique({
    where: {
      providerId_accountId: {
        providerId: "auth0",
        accountId: identity.subject,
      },
    },
    select: { userId: true },
  });
  return link?.userId === userId ? identity.id : null;
}

// A five-minute enrollment rehearsal. No Dashboard or workspace permission
// is issued here. Keep the Better Auth catch-all handler private.
export function createPilot(
  db: PrismaClient,
  env: NodeJS.ProcessEnv,
  limiter: RateLimiter,
  login?: LoginOptions,
) {
  const { baseURL, issuer, secret, clientId, clientSecret } = pilotConfig(env);
  const auth = betterAuth({
    baseURL,
    secret,
    ...(login
      ? {
          trustedOrigins: [baseURL, "https://appleid.apple.com"],
          emailAndPassword: {
            enabled: true,
            disableSignUp: true,
            requireEmailVerification: true,
          },
          socialProviders: {
            ...(env.PILOT_GOOGLE_CLIENT_ID
              ? {
                  google: {
                    clientId: required(env, "PILOT_GOOGLE_CLIENT_ID"),
                    clientSecret: required(env, "PILOT_GOOGLE_CLIENT_SECRET"),
                    disableSignUp: true,
                  },
                }
              : {}),
            ...(env.PILOT_APPLE_CLIENT_ID
              ? {
                  apple: {
                    clientId: required(env, "PILOT_APPLE_CLIENT_ID"),
                    clientSecret: required(env, "PILOT_APPLE_CLIENT_SECRET"),
                    disableSignUp: true,
                  },
                }
              : {}),
          },
        }
      : {}),
    database: prismaAdapter(db, { provider: "postgresql", transaction: true }),
    user: { modelName: "authUser" },
    session: {
      modelName: "authSession",
      expiresIn: 300,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    verification: { modelName: "authVerification" },
    account: {
      modelName: "authAccount",
      encryptOAuthTokens: true,
      updateAccountOnSignIn: false,
      accountLinking: { enabled: false, disableImplicitLinking: true },
    },
    advanced: {
      cookiePrefix: "lovat-pilot",
      useSecureCookies: true,
      ...(login
        ? {
            cookies: {
              state: {
                attributes: { sameSite: "none" as const, secure: true },
              },
            },
          }
        : {}),
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            if (!(await mappedIdentity(db, issuer, session.userId)))
              return false;
            return { data: session };
          },
        },
      },
    },
    plugins: [
      genericOAuth({
        config: [
          {
            providerId: "auth0",
            clientId,
            clientSecret,
            discoveryUrl: issuer + ".well-known/openid-configuration",
            scopes: ["openid", "profile", "email"],
            pkce: true,
            disableSignUp: true,
            requireIdTokenVerification: true,
            authorizationUrlParams: { prompt: "login", max_age: "0" },
          },
        ],
      }),
    ],
  });
  return async (request: Request, peer?: string): Promise<Response> => {
    const url = new URL(request.url);
    const headers = {
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; form-action 'self'; frame-ancestors 'none'",
    };
    const reply = (status: number, body: string) =>
      new Response(body, { status, headers });
    const page = (body: string) =>
      new Response(body, {
        headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
      });
    if (url.origin !== baseURL || request.headers.has("authorization"))
      return reply(403, "Forbidden");
    if (
      login &&
      (url.pathname.startsWith("/api/auth/dashboard/") ||
        url.pathname === "/api/auth/callback/google" ||
        url.pathname === "/api/auth/callback/apple")
    )
      return loginRoute(request, peer, baseURL, login, limiter, {
        handle: (req) => auth.handler(req),
        sessionId: async (headers) =>
          (await auth.api.getSession({ headers }))?.session.id,
        email: async (email, password) => {
          const result = await auth.api.signInEmail({
            body: { email, password },
          });
          if (!result.token) return;
          return (
            await db.authSession.findUnique({
              where: { token: result.token },
              select: { id: true },
            })
          )?.id;
        },
      });
    if (request.method === "POST" && request.headers.get("origin") !== baseURL)
      return reply(403, "Forbidden");
    const route = request.method + " " + url.pathname;
    try {
      if (route === "GET /api/auth/pilot")
        return page(
          '<title>Lovat staging</title><h1>Check your Lovat account</h1><p>This test leaves your Dashboard login unchanged.</p><form method="post" action="/api/auth/start"><button>Continue with Auth0</button></form>',
        );
      if (route === "GET /api/auth/confirmed") {
        const current = await auth.api.getSession({ headers: request.headers });
        if (!current || !(await mappedIdentity(db, issuer, current.user.id)))
          return reply(401, "Sign in with a staged account.");
        return page(
          '<title>Lovat staging</title><h1>Account mapping confirmed</h1><p>Your Dashboard login is unchanged.</p><form method="post" action="/api/auth/sign-out"><button>End test session</button></form>',
        );
      }
      if (
        ![
          "POST /api/auth/start",
          "GET /api/auth/callback/auth0",
          "POST /api/auth/sign-out",
        ].includes(route)
      )
        return reply(404, "Not found");
      if (!peer || !(await limiter.consume("pilot:" + peer, 60, 60)))
        return reply(429, "Try again later");
      const start = route === "POST /api/auth/start";
      const forwarded = new Headers();
      for (const key of ["cookie", "origin"]) {
        const value = request.headers.get(key);
        if (value) forwarded.set(key, value);
      }
      if (request.method === "POST")
        forwarded.set("content-type", "application/json");
      const result = await auth.handler(
        new Request(
          start
            ? baseURL + "/api/auth/sign-in/social"
            : route === "POST /api/auth/sign-out"
              ? baseURL + "/api/auth/sign-out"
              : url,
          {
            headers: forwarded,
            method: request.method,
            body: start
              ? JSON.stringify({
                  provider: "auth0",
                  callbackURL: baseURL + "/api/auth/confirmed",
                })
              : request.method === "POST"
                ? "{}"
                : undefined,
          },
        ),
      );
      const out = new Headers(headers);
      for (const c of result.headers.getSetCookie())
        out.append("Set-Cookie", c);
      if (start && result.ok) {
        const body = (await result.json()) as { url?: string };
        if (!body.url || new URL(body.url).origin !== new URL(issuer).origin)
          return reply(502, "Provider unavailable");
        out.set("Location", body.url);
      } else if (
        route === "GET /api/auth/callback/auth0" &&
        result.headers.get("location") === baseURL + "/api/auth/confirmed"
      ) {
        out.set("Location", baseURL + "/api/auth/confirmed");
      } else if (route === "POST /api/auth/sign-out" && result.ok) {
        out.set("Location", baseURL + "/api/auth/pilot");
      } else
        return new Response("Account check failed", {
          status: 400,
          headers: out,
        });
      return new Response(null, { status: 303, headers: out });
    } catch {
      return reply(503, "Account check unavailable");
    }
  };
}
