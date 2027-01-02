import type { PrismaClient } from "@lovat/db";
import type { Analyze } from "../services/analysis.js";
import { Redis } from "ioredis";
import { ProjectionCache } from "./platform/projection-cache.js";
import { createApp } from "./app.js";
import { AuthService } from "./modules/auth/service.js";
import { SessionList } from "./modules/auth/sessions.js";
import { PreferencesService } from "./modules/preferences/service.js";
import { Authorizer } from "./platform/authorization.js";
import { RateLimit } from "./platform/rate-limit.js";
import { createTokens } from "./platform/tokens.js";

export async function startV2(options: {
  pilot?: import("../pilot-sessions.js").PilotSessions;
  db: PrismaClient;
  analyze: Analyze;
  issuer: string;
  audience: string;
  origins: readonly string[];
  redisUrl: string;
  prefix: string;
  env: NodeJS.ProcessEnv;
}) {
  const { db, env } = options;
  if (env.LOVAT_V2_ENABLED !== "1") return undefined;

  const issuer = new URL(options.issuer);
  if (
    issuer.protocol !== "https:" ||
    issuer.username ||
    issuer.password ||
    issuer.search ||
    issuer.hash ||
    !issuer.pathname.endsWith("/")
  ) {
    throw new Error(
      "v2 requires a valid HTTPS Auth0 issuer with a trailing slash",
    );
  }
  const clients = [
    ...new Set(
      (env.LOVAT_V2_AUTH0_CLIENT_IDS ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ];
  const revisionKey = env.LOVAT_V2_REVISION_KEY ?? "";
  const bindingKeyVersion = env.LOVAT_V2_BINDING_KEY_VERSION ?? "v1";
  const rawBindingKeys: unknown = JSON.parse(env.LOVAT_V2_BINDING_KEYS ?? "{}");
  if (
    !rawBindingKeys ||
    typeof rawBindingKeys !== "object" ||
    Array.isArray(rawBindingKeys) ||
    !Object.entries(rawBindingKeys).every(
      ([version, key]) =>
        /^[A-Za-z0-9_-]{1,24}$/.test(version) &&
        typeof key === "string" &&
        /^[A-Za-z0-9_-]{43,128}$/.test(key),
    )
  ) {
    throw new Error("v2 requires a versioned set of session HMAC keys");
  }
  const bindingKeys = Object.assign(
    Object.create(null) as Record<string, string>,
    rawBindingKeys,
  );
  const bindingKey = bindingKeys[bindingKeyVersion];
  const initialSeason = Number(env.LOVAT_V2_INITIAL_SEASON ?? "2026");
  if (
    !bindingKey ||
    !/^[A-Za-z0-9_-]{43,128}$/.test(revisionKey) ||
    !clients.length ||
    !Number.isInteger(initialSeason) ||
    initialSeason < 1992 ||
    initialSeason > 2200
  ) {
    throw new Error(
      "v2 authentication, revision key and season settings are invalid",
    );
  }

  const namespace = options.prefix + "v2";
  const redis = new Redis(options.redisUrl, {
    lazyConnect: true,
    connectTimeout: 1000,
    commandTimeout: 1000,
    maxRetriesPerRequest: 0,
    enableOfflineQueue: false,
    retryStrategy: (attempt) => Math.min(attempt * 150, 1000),
  });
  const tokens = createTokens({
    issuer: issuer.href,
    audience: options.audience,
    clients,
  });
  if (options.pilot) {
    if ("pilot" in bindingKeys) throw new Error("Reserved pilot binding key");
    bindingKeys.pilot = options.pilot.bindingKey;
  }
  const authorizer = new Authorizer(db, redis, { namespace, bindingKeys });
  const auth = new AuthService(db, authorizer, tokens, {
    clients,
    bindingKeyVersion,
    bindingKey,
    initialSeason,
  });

  let ready = false;
  let recovering: Promise<void> | undefined;
  const recover = () => {
    if (recovering) return recovering;
    recovering = (async () => {
      const eviction = await redis.config("GET", "maxmemory-policy");
      if (!Array.isArray(eviction) || eviction[1] !== "noeviction")
        throw new Error("v2 authorization requires Redis noeviction");
      while ((await auth.reconcile()) === 100) {
        // Process only durable interrupted intents at startup or reconnect.
      }
      ready = redis.status === "ready";
    })().finally(() => {
      recovering = undefined;
    });
    return recovering;
  };
  redis.on("close", () => {
    ready = false;
  });
  redis.on("error", () => {
    ready = false;
  });
  try {
    await redis.connect();
    await db.$queryRaw`SELECT 1 FROM "AppSession" LIMIT 0`;
    await recover();
  } catch {
    redis.disconnect();
    throw new Error("v2 API initialization failed");
  }
  redis.on("ready", () => {
    void recover().catch(() => {
      ready = false;
    });
  });

  const app = createApp({
    pilot: options.pilot,
    db,
    analyze: options.analyze,
    tokens,
    authorizer,
    auth,
    preferences: new PreferencesService(authorizer),
    sessions: new SessionList(db, redis, namespace, revisionKey),
    rateLimit: new RateLimit(redis, namespace),
    projectionCache: new ProjectionCache(redis, namespace),
    origins: options.origins,
    revisionKey,
    initialSeason,
    contactRecipient: env.LOVAT_V2_CONTACT_RECIPIENT,
    ready: () => ready,
    telemetry: (event) =>
      console.log(JSON.stringify({ event: "v2_request", ...event })),
  });
  return {
    fetch: app.fetch,
    stopAccepting: app.stopAccepting,
    ready: () => ready,
    async close() {
      ready = false;
      await redis.quit().catch(() => redis.disconnect());
    },
  };
}
