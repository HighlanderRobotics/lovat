import { createDb } from "@lovat/db/factory";
import Redis from "ioredis";
import { createTokens } from "./platform/tokens.ts";
import { Authorizer } from "./platform/authorization.ts";
import { AuthService } from "./modules/auth/service.ts";
import { PreferencesService } from "./modules/preferences/service.ts";
import { SessionList } from "./modules/auth/sessions.ts";
import { RateLimit } from "./platform/rate-limit.ts";
import { createApp } from "./app.ts";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

const issuer = new URL(required("AUTH_ISSUER"));
if (issuer.protocol !== "https:" || !issuer.pathname.endsWith("/"))
  throw new Error("AUTH_ISSUER must be HTTPS with a trailing slash");
const clients = required("AUTH_CLIENT_IDS")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const origins = required("APP_ORIGINS")
  .split(",")
  .map((value) => new URL(value).origin);
const bindingKeys = JSON.parse(required("SESSION_BINDING_KEYS")) as Record<
  string,
  string
>;
const bindingKeyVersion = required("SESSION_BINDING_KEY_VERSION");
if (
  !Object.values(bindingKeys).every(
    (key) => typeof key === "string" && key.length >= 43,
  ) ||
  !bindingKeys[bindingKeyVersion]
)
  throw new Error(
    "Session HMAC keys must contain at least 256 bits of random material",
  );
const revisionKey = required("APP_REVISION_KEY");
if (revisionKey.length < 43)
  throw new Error(
    "APP_REVISION_KEY must contain at least 256 bits of random material",
  );
const initialSeason = Number(required("APP_INITIAL_SEASON"));
if (
  !Number.isInteger(initialSeason) ||
  initialSeason < 1992 ||
  initialSeason > 9999
)
  throw new Error("APP_INITIAL_SEASON is invalid");
const namespace = process.env.APP_REDIS_NAMESPACE ?? "lovat:app:v2";
if (!/^[a-zA-Z0-9:_-]{1,80}$/.test(namespace))
  throw new Error("APP_REDIS_NAMESPACE is invalid");
const db = createDb(required("DATABASE_URL"), {
  max: 4,
  connectionTimeoutMillis: 500,
  statement_timeout: 1500,
});
const redis = new Redis(required("REDIS_URL"), {
  lazyConnect: true,
  connectTimeout: 500,
  commandTimeout: 500,
  maxRetriesPerRequest: 0,
  enableOfflineQueue: false,
  retryStrategy: (attempt) => Math.min(attempt * 100, 1000),
});
const tokens = createTokens({
  issuer: issuer.href,
  audience: "https://api.lovat.app",
  clients,
});
const authorizer = new Authorizer(db, redis, { namespace, bindingKeys });
const auth = new AuthService(db, authorizer, tokens, {
  clients,
  bindingKeyVersion,
  bindingKey: bindingKeys[bindingKeyVersion],
  initialSeason,
});
let ready = false;
const runtime = createApp({
  tokens,
  authorizer,
  auth,
  preferences: new PreferencesService(db, authorizer),
  sessions: new SessionList(db, redis, namespace, revisionKey),
  rateLimit: new RateLimit(redis, namespace),
  origins,
  revisionKey,
  ready: () => ready,
  clientAddress: (request) =>
    runtime.app.server?.requestIP(request)?.address ?? "unknown",
  telemetry: (event) => {
    process.stdout.write(`${JSON.stringify(event)}\n`);
  },
});

try {
  await redis.connect();
  await db.$queryRaw`SELECT 1`;
  // Startup reconciliation is bounded. Readiness stays false while backlog remains.
  while ((await auth.reconcile()) === 100) {
    /* Continue the finite durable backlog. */
  }
  ready = true;
  redis.on("close", () => {
    ready = false;
  });
  redis.on("ready", () => {
    ready = true;
  });
  redis.on("error", () => {
    ready = false;
  });
  runtime.app.listen({
    hostname: process.env.HOST ?? "0.0.0.0",
    port: Number(process.env.PORT ?? 3000),
  });
} catch {
  ready = false;
  await redis.quit().catch(() => redis.disconnect());
  await db.$disconnect();
  throw new Error("App API initialization failed");
}

let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  ready = false;
  runtime.stopAccepting();
  const hardStop = setTimeout(() => process.exit(1), 10000);
  try {
    await runtime.app.stop(false);
    await redis.quit();
    await db.$disconnect();
    clearTimeout(hardStop);
    process.exitCode = 0;
  } catch {
    process.exitCode = 1;
  }
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
