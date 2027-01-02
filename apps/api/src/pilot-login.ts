import { createHash } from "node:crypto";
import { secret } from "./v2/platform/crypto.js";
import type { OAuthState } from "./services/slack.js";
import type { PilotSessions } from "./pilot-sessions.js";
import type { RateLimiter } from "./identity.js";
import { z } from "zod";

export interface LoginOptions {
  sessions: PilotSessions;
  store: OAuthState;
  origins: readonly string[];
}
const platform = z.enum(["web", "android", "ios", "macos", "linux", "windows"]);
const start = z.object({
  provider: z.enum(["google", "apple"]),
  challenge: z.string().regex(/^[0-9a-f]{64}$/),
  state: z.string().regex(/^[0-9a-f]{32,80}$/),
  platform,
  origin: z.string().optional(),
});
const nativeReturn = "com.frc8033.lovatdashboard://login";
const form = z.object({
  email: z.email(),
  password: z.string().min(1).max(256),
  platform,
});
const exchange = z.object({
  code: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  verifier: z.string().regex(/^[0-9a-f]{64}$/),
});
export async function loginRoute(
  request: Request,
  peer: string | undefined,
  base: string,
  options: LoginOptions,
  limiter: RateLimiter,
  auth: {
    handle: (req: Request) => Promise<Response>;
    sessionId: (headers: Headers) => Promise<string | undefined>;
    email: (email: string, password: string) => Promise<string | undefined>;
  },
) {
  const { store, sessions, origins } = options;
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  const apple = url.pathname === "/api/auth/callback/apple";
  const allowed = (value: string) =>
    origins.includes(value) &&
    value.startsWith("https://") &&
    new URL(value).origin === value;
  const headers = new Headers({
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
    vary: "Origin",
  });
  const deny = (status = 401) =>
    new Response("Sign-in unavailable", { status, headers });
  if (origin && !apple) {
    if (!allowed(origin)) return deny(403);
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  }
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers });
  const redirect = (to: string) => {
    headers.set("Location", to);
    return new Response(null, { status: 303, headers });
  };
  const grant = async (id: string | undefined, device: string) => {
    const result = id && (await sessions.issue(id, device));
    return result ? Response.json(result, { headers }) : deny();
  };
  try {
    if (!peer || !(await limiter.consume("login:" + peer, 60, 60)))
      return deny(429);
    if (
      request.method === "GET" &&
      url.pathname === "/api/auth/dashboard/start"
    ) {
      const flow = start.parse(Object.fromEntries(url.searchParams));
      if (flow.platform === "web" && (!flow.origin || !allowed(flow.origin)))
        return deny(403);
      const result = await auth.handle(
        new Request(base + "/api/auth/sign-in/social", {
          method: "POST",
          headers: { "Content-Type": "application/json", origin: base },
          body: JSON.stringify({
            provider: flow.provider,
            callbackURL: base + "/api/auth/confirmed",
          }),
        }),
      );
      if (!result.ok) return deny();
      const target = new URL(((await result.json()) as { url: string }).url);
      if (
        target.origin !==
        (flow.provider === "apple"
          ? "https://appleid.apple.com"
          : "https://accounts.google.com")
      )
        return deny();
      const state = target.searchParams.get("state");
      if (!state) return deny();
      await store.put("dashboard:" + state, JSON.stringify(flow), 300);
      for (const cookie of result.headers.getSetCookie())
        headers.append("Set-Cookie", cookie);
      return redirect(target.href);
    }
    // Apple form_post is normalized by Better Auth to a top-level GET.
    // Consume the one-use launch only on that follow-up, with the state cookie.
    if (apple && request.method === "POST") {
      if (origin !== "https://appleid.apple.com" || url.search)
        return deny(403);
      const normalized = await auth.handle(request);
      const location = normalized.headers.get("location");
      if (!location) return deny();
      const next = new URL(location);
      if (
        next.origin !== base ||
        next.pathname !== url.pathname ||
        !next.searchParams.get("state")
      )
        return deny();
      return redirect(next.href);
    }
    if (
      request.method === "GET" &&
      (apple || url.pathname === "/api/auth/callback/google")
    ) {
      const state = url.searchParams.get("state");
      if (!state || state.length > 512) return deny();
      const saved = await store.take("dashboard:" + state);
      if (!saved) return deny();
      const flow = start.parse(JSON.parse(saved));
      if (flow.provider !== (apple ? "apple" : "google")) return deny();
      const target = new URL(
        flow.platform === "web" ? flow.origin! + "/" : nativeReturn,
      );
      const result = await auth.handle(request);
      const cookies = result.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");
      const id =
        result.headers.get("location") === base + "/api/auth/confirmed" &&
        cookies
          ? await auth.sessionId(new Headers({ cookie: cookies }))
          : undefined;
      const params = new URLSearchParams({ state: flow.state });
      if (id) {
        const code = secret();
        await store.put(
          "signin:" + code,
          JSON.stringify({
            id,
            challenge: flow.challenge,
            platform: flow.platform,
          }),
          60,
        );
        params.set("lovatCode", code);
      } else params.set("lovatError", "denied");
      if (flow.platform === "web") target.hash = params.toString();
      else target.search = params.toString();
      return redirect(target.href);
    }
    if (
      request.method !== "POST" ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json"
    )
      return deny(400);
    const data = await request.json();
    if (url.pathname === "/api/auth/dashboard/email") {
      const input = form.parse(data);
      const label = createHash("sha256")
        .update(input.email.toLowerCase())
        .digest("hex");
      if (!(await limiter.consume("login-email:" + label, 6, 60)))
        return deny(429);
      return await grant(
        await auth.email(input.email, input.password),
        input.platform,
      );
    }
    if (url.pathname === "/api/auth/dashboard/exchange") {
      const { code, verifier } = exchange.parse(data);
      const saved = await store.take("signin:" + code);
      if (!saved) return deny();
      const receipt = JSON.parse(saved);
      if (
        receipt.challenge !==
        createHash("sha256").update(verifier).digest("hex")
      )
        return deny();
      return await grant(receipt.id, receipt.platform);
    }
    if (url.pathname === "/api/auth/dashboard/logout") {
      const { token } = z.object({ token: z.string().max(64) }).parse(data);
      await sessions.revoke(token);
      return new Response(null, { status: 204, headers });
    }
    return deny(404);
  } catch {
    return deny();
  }
}
