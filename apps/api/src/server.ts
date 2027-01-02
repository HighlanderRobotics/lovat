import { configuredAccountLink } from "./services/accountLink.js";
import { createProvisioner } from "./provision.js";
import { startApi } from "./runtime.js";
import { createOfficialReader } from "./official.js";
import { createAnalysisService } from "./analysis.js";
import { createApi } from "./app.js";
import { accessScope } from "./auth.js";
import { assertTeamContext } from "./domain/teamSwitch.js";
import { createIdentityService } from "./identity.js";
import { createState } from "./state.js";
import { createSignatureVerifier } from "./signatures.js";
import { configuredFormPhotoBucket } from "./services/formPhotos.js";
import { createServices } from "./services/index.js";
import { createRepository } from "./repository.js";
import { startV2 } from "./v2/runtime.js";
import { guardMetricStore } from "./metric-cache-redis.js";

const issuer = process.env.AUTH0_ISSUER;
const audience = process.env.AUTH0_AUDIENCE;
if (!issuer || !audience) {
  throw new Error("AUTH0_ISSUER and AUTH0_AUDIENCE are required");
}
const port = Number(process.env.PORT ?? 3001);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error("Invalid PORT");
}

// Only the executable entrypoint imports the connection-owning database package.
const { createDb } = await import("@lovat/db");
const db = createDb(process.env.DATABASE_URL, {
  maxConnections: 4,
  idleTimeoutMs: 30_000,
  statementTimeoutMs: 8_000,
});
const repository = createRepository(db);
const redisUrl = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";
const prefix = process.env.REDIS_KEY_PREFIX ?? "lovat:rewrite:";
const origins = (process.env.CORS_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const useMetricCache = process.env.LOVAT_METRIC_CACHE === "1";
const state = createState(redisUrl, prefix, {
  guardMetricRevisionsInPostgres: useMetricCache,
});
const accountLink = configuredAccountLink(process.env, issuer, state.oauth);
if (accountLink) origins.push(new URL(accountLink.baseUrl).origin);
const dashboardPilot =
  process.env.LOVAT_AUTH_PILOT === "1" &&
  process.env.LOVAT_AUTH_DASHBOARD === "1"
    ? (await import("./pilot-sessions.js")).pilotSessions(
        db,
        process.env.AUTH0_PILOT_ISSUER!,
        process.env.BETTER_AUTH_SECRET!,
      )
    : undefined;
const pilot =
  process.env.LOVAT_AUTH_PILOT === "1"
    ? (await import("./auth-pilot.js")).createPilot(
        db,
        process.env,
        state.limiter,
        dashboardPilot
          ? { sessions: dashboardPilot, store: state.oauth, origins }
          : undefined,
      )
    : undefined;

const identity = createIdentityService(db, {
  pilot: dashboardPilot,
  issuer,
  audience,
  limiter: state.limiter,
  provision: createProvisioner(db, issuer),
});
if (useMetricCache) {
  const [installed] = await db.$queryRaw<{ ready: boolean }[]>`
    SELECT to_regprocedure('lovat_metric_subjects_changed()') IS NOT NULL AS ready
  `;
  if (!installed?.ready)
    throw new Error("Metric writer revision migration is required");
}
const analyze = createAnalysisService(
  repository,
  useMetricCache
    ? guardMetricStore(state.metrics, async (teams) => {
        const rows = await db.analysisRevision.findMany({
          where: { teamNumber: { in: [...teams] } },
          select: { teamNumber: true, revision: true },
        });
        const byTeam = new Map(
          rows.map((row) => [row.teamNumber, String(row.revision)]),
        );
        return teams.map((team) => byTeam.get(team) ?? "0");
      })
    : undefined,
  undefined,
  process.env.RAILWAY_ENVIRONMENT_NAME === "staging"
    ? (counts) =>
        console.log(JSON.stringify({ event: "metric_cache", ...counts }))
    : undefined,
);
const v2 = await startV2({
  pilot: dashboardPilot,
  db,
  analyze,
  issuer,
  audience,
  origins,
  redisUrl,
  prefix,
  env: process.env,
});
const services = createServices({
  accountLink,
  formPhotos: configuredFormPhotoBucket(process.env),
  slack: {
    baseUrl: process.env.BASE_URL ?? "https://api.lovat.app",
    state: state.oauth,
    clientId: process.env.SLACK_CLIENT_ID,
    clientSecret: process.env.SLACK_CLIENT_SECRET,
  },
  analyze,
  official: createOfficialReader(process.env.TBA_KEY),
  website: process.env.LOVAT_WEBSITE ?? "https://lovat.app",
  baseUrl: process.env.BASE_URL ?? "https://api.lovat.app",
  commit: process.env.RAILWAY_GIT_COMMIT_SHA ?? "no commit id",
});
const api = createApi({
  analyze,
  repository,
  authenticate: async (authorization, context) => {
    const session = await identity(authorization);
    assertTeamContext(session, context);
    return accessScope(session.user);
  },
  services: {
    limiter: state.limiter,
    router: services,
    db,
    authenticate: identity,
    verifySignature: createSignatureVerifier({
      lovatKey: process.env.LOVAT_SIGNING_KEY,
      slackSecret: process.env.SLACK_SIGNING_SECRET,
    }),
  },
  ready: async () => {
    try {
      await db.$queryRaw`SELECT 1`;
      return (!v2 || v2.ready()) && (await state.ready());
    } catch {
      return false;
    }
  },
  origins,
  log: (event) => console.log(JSON.stringify(event)),
});
export const runtime = startApi(api, {
  pilot,
  port,
  hostname: process.env.HOST ?? "0.0.0.0",
  db,
  origins,
  v2,
});
console.log(
  JSON.stringify({
    event: "listening",
    port: runtime.server.port,
    runtime: "bun",
  }),
);
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  api.drain();
  const deadline = setTimeout(() => {
    void runtime.stop(true);
    process.exit(1);
  }, 15000);
  deadline.unref();
  try {
    await runtime.stop();
    await Promise.all([db.$disconnect(), state.close(), v2?.close()]);
    clearTimeout(deadline);
  } catch {
    process.exit(1);
  }
}
process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
