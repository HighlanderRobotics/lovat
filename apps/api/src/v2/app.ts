import { Elysia } from "elysia";
import { operations, Envelope, type OperationId } from "@lovat/contracts";
import type { Tokens } from "./platform/tokens.js";
import { Authorizer, type Authorization } from "./platform/authorization.js";
import { AppProblem, fail } from "./platform/problem.js";
import { canonical } from "./platform/crypto.js";
import { authRoutes } from "./modules/auth/routes.js";
import { preferenceRoutes } from "./modules/preferences/routes.js";
import { preferenceOptions } from "./modules/preferences/options.js";
import { profileRoutes } from "./modules/profile/routes.js";
import { onboardingRoutes } from "./modules/onboarding/routes.js";
import type { Database } from "./platform/database.js";
import { onboardingCatalog } from "./modules/onboarding/catalog.js";
import { requestTeamCode } from "./modules/onboarding/request-code.js";
import { joinTeam } from "./modules/onboarding/join.js";
import { eventAlliances } from "./modules/events/alliances.js";
import { matchRoutes } from "./modules/matches/routes.js";
import { createMatchService } from "./modules/matches/service.js";
import { picklistRoutes } from "./modules/picklists/routes.js";
import { createPicklistService } from "./modules/picklists/service.js";
import { teamRoutes } from "./modules/team/routes.js";
import { createTeamService } from "./modules/team/service.js";
import type { Analyze } from "../services/analysis.js";
import { eventRankings } from "./modules/events/rankings.js";
import { eventHome } from "./modules/events/home.js";
import { eventSchedule } from "./modules/events/schedule.js";
import { eventRoster } from "./modules/events/roster.js";
import { contactRoute } from "./modules/profile/contact.js";
import { memberRoutes } from "./modules/workspace/members.js";
import { reportAnnotationRoutes } from "./modules/reports/annotations.js";
import { reportTimeline } from "./modules/reports/timeline.js";
import { scoutingCoverageRoutes } from "./modules/scouting/coverage.js";
import { scoutingShiftRoutes } from "./modules/scouting/shift-routes.js";
import { scoutingAllianceRoutes } from "./modules/scouting/alliances/routes.js";
import { scoutingDirectory } from "./modules/scouting/directory.js";
import { workspaceSummary } from "./modules/workspace/summary.js";
import {
  schema,
  readJson,
  query,
  etag,
  matches,
  representation,
} from "./platform/http.js";
import { AuthService } from "./modules/auth/service.js";
import { SessionList } from "./modules/auth/sessions.js";
import { PreferencesService } from "./modules/preferences/service.js";
import { RateLimit } from "./platform/rate-limit.js";
import type { ProjectionCache } from "./platform/projection-cache.js";

export type Dependencies = {
  db: Database;
  analyze: Analyze;
  pilot?: import("../pilot-sessions.js").PilotSessions;
  tokens: Tokens;
  authorizer: Authorizer;
  auth: AuthService;
  sessions: SessionList;
  preferences: PreferencesService;
  rateLimit: RateLimit;
  projectionCache?: ProjectionCache;
  origins: readonly string[];
  revisionKey: string;
  initialSeason?: number;
  contactRecipient?: string;
  ready: () => boolean;
  clientAddress?: (request: Request) => string;
  telemetry?: (event: {
    operationId: string;
    requestId: string;
    status: number;
    durationMs: number;
    problemCode?: string;
  }) => void;
};

export function createApp(deps: Dependencies) {
  let active = 0;
  let stopping = false;
  const peers = new WeakMap<Request, string>();
  const app = new Elysia({
    aot: true,
    normalize: false,
    serve: { maxRequestBodySize: 1024 * 1024 },
  });
  const allBindings = [
    ...authRoutes(deps.auth, deps.sessions, deps.rateLimit),
    ...preferenceRoutes(deps.preferences, deps.revisionKey),
    preferenceOptions(deps.db, deps.preferences, deps.revisionKey),
    ...profileRoutes(deps.authorizer),
    contactRoute(deps.db, deps.authorizer, deps.contactRecipient),
    ...onboardingRoutes(deps.authorizer),
    onboardingCatalog(deps.db, deps.revisionKey),
    requestTeamCode(deps.db, deps.authorizer, deps.rateLimit),
    joinTeam(
      deps.authorizer,
      deps.rateLimit,
      deps.revisionKey,
      deps.initialSeason ?? 2026,
    ),
    eventRoster(deps.db, deps.preferences, deps.revisionKey),
    eventSchedule(deps.db, deps.authorizer, deps.preferences, deps.revisionKey),
    eventHome(deps.db, deps.authorizer, deps.preferences, deps.revisionKey),
    eventRankings(deps.db, deps.preferences, deps.revisionKey),
    eventAlliances(deps.db, deps.preferences),
    ...picklistRoutes(
      createPicklistService(
        deps.db,
        deps.authorizer,
        deps.preferences,
        deps.analyze,
        deps.rateLimit,
      ),
    ),
    ...teamRoutes(
      createTeamService(
        deps.db,
        deps.authorizer,
        deps.preferences,
        deps.analyze,
        deps.revisionKey,
      ),
    ),
    ...matchRoutes(
      createMatchService(
        deps.db,
        deps.authorizer,
        deps.preferences,
        deps.revisionKey,
      ),
    ),
    ...reportAnnotationRoutes(
      deps.db,
      deps.authorizer,
      deps.revisionKey,
      deps.preferences,
    ),
    reportTimeline(
      deps.db,
      deps.authorizer,
      deps.revisionKey,
      deps.projectionCache,
    ),
    ...scoutingDirectory(
      deps.db,
      deps.authorizer,
      deps.preferences,
      deps.revisionKey,
    ),
    ...scoutingShiftRoutes(deps.db, deps.authorizer, deps.preferences),
    ...scoutingAllianceRoutes(deps.db, deps.authorizer, deps.preferences),
    ...scoutingCoverageRoutes(
      deps.db,
      deps.authorizer,
      deps.preferences,
      deps.revisionKey,
    ),
    workspaceSummary(deps.db, deps.authorizer, deps.preferences),
    ...memberRoutes(
      deps.db,
      deps.authorizer,
      deps.preferences,
      deps.revisionKey,
    ),
  ];
  const bindings = new Map(
    allBindings.map((binding) => [binding.operationId, binding]),
  );
  if (
    bindings.size !== allBindings.length ||
    Object.keys(operations).some((id) => !bindings.has(id as OperationId))
  )
    throw new Error("Missing or duplicate operation bindings");
  const validators = Object.fromEntries(
    Object.entries(operations).map(([id, op]) => [
      id,
      {
        input: "input" in op ? schema(op.input) : null,
        output: schema(Envelope(op.output)),
      },
    ]),
  );

  async function execute(
    id: OperationId,
    request: Request,
    params: Record<string, string>,
    headers: Headers,
  ) {
    if (request.url.length > 8192) fail(414, "request_target_too_large");
    let headerBytes = 0;
    request.headers.forEach((value, key) => {
      headerBytes += Buffer.byteLength(key) + Buffer.byteLength(value) + 4;
    });
    if (headerBytes > 16384) fail(431, "headers_too_large");
    const origin = request.headers.get("origin");
    if (origin && !deps.origins.includes(origin)) fail(403, "origin_denied");
    if (origin) {
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Vary", "Origin");
    }

    const binding = bindings.get(id)!;
    if (Object.values(params).some((value) => !value || value.length > 128))
      fail(400, "invalid_request");
    const validator = validators[id];
    const input = validator.input
      ? validator.input(
          await readJson(request, binding.maxBodyBytes ?? 1024 * 1024),
        )
      : undefined;
    const key = request.headers.get("idempotency-key") ?? "";
    const repeatedQuery: Record<string, string[]> = Object.create(null);
    const options = query(
      request,
      binding.queries ?? [],
      binding.repeatedQueries,
      repeatedQuery,
    );
    if (request.headers.has("x-lovat-min-revision") && !binding.minimumRevision)
      fail(400, "invalid_revision");
    let state: Authorization | undefined;
    let authorizationCacheHit = false;
    let access: Awaited<ReturnType<Tokens["access"]>> | undefined;
    if (binding.authentication !== "anonymous") {
      const authorization = request.headers.get("authorization");
      if (!authorization?.startsWith("Bearer ") || authorization.length > 16384)
        fail(401, "invalid_authentication_proof");
      const raw = authorization.slice(7);
      if (raw.startsWith("pilot.")) {
        if (
          binding.authentication !== "session" ||
          request.headers.get("x-lovat-session") !== raw
        )
          fail(401, "invalid_authentication_proof");
        access =
          (await deps.pilot?.resolve(raw)) ??
          fail(401, "invalid_authentication_proof");
      } else access = await deps.tokens.access(raw);
      if (binding.authentication === "session") {
        state = await deps.authorizer.authorize(
          access,
          request.headers.get("x-lovat-session") ?? "",
          (hit) => {
            authorizationCacheHit = hit;
          },
        );
        await deps.rateLimit.take(
          (request.method === "GET" ? "read:" : "write:") + state.identityId,
          request.method === "GET" ? 30 : 15,
          request.method === "GET" ? 300 : 60,
        );
      }
    }
    const result = await binding.handle({
      request,
      params,
      query: options,
      repeatedQuery,
      input,
      key,
      clientAddress:
        peers.get(request) ?? deps.clientAddress?.(request) ?? "unknown",
      proof: access,
      authorization: state,
    });
    let status = result.status ?? 200;
    const body = representation(
      result.data,
      result.generatedAt ?? new Date().toISOString(),
      result.dataRevision,
    );
    if (result.location) headers.set("Location", result.location);
    // Response schemas execute on the serialized boundary; no ORM fields leak.
    try {
      validator.output(body);
    } catch {
      fail(500, "invalid_server_response");
    }
    const serialized = canonical(body);
    if (Buffer.byteLength(serialized) > 2 * 1024 * 1024)
      fail(503, "projection_too_large");
    if (result.replayed) headers.set("Idempotency-Replayed", "true");
    if (status !== 204)
      headers.set("Content-Type", "application/json; charset=utf-8");
    headers.set("Cache-Control", "no-store");
    if (binding.validator) {
      const tag = etag(body);
      headers.set("ETag", tag);
      if (request.method === "GET") {
        headers.set("Cache-Control", "private, no-cache, no-transform");
      }
      if (
        request.method === "GET" &&
        matches(request.headers.get("if-none-match"), tag)
      )
        status = 304;
    }

    if (state && binding.finalAuthorization !== "revocation-acknowledgement") {
      if (binding.finalAuthorization === "refresh")
        state = await deps.authorizer.authorize(
          access!,
          request.headers.get("x-lovat-session")!,
        );
      await deps.authorizer.assertCurrent(state);
    }
    if (id === "preferences.get" || id === "profile.get") {
      headers.set("X-Lovat-Cache", authorizationCacheHit ? "hit" : "miss");
    }
    return new Response(status === 304 || status === 204 ? null : serialized, {
      status,
      headers,
    });
  }

  async function handle(
    id: OperationId,
    request: Request,
    params: Record<string, string>,
  ) {
    const requestId = crypto.randomUUID();
    const start = performance.now();
    const headers = new Headers({
      "X-Request-Id": requestId,
      "Access-Control-Expose-Headers":
        "ETag, X-Request-Id, Retry-After, Location, Idempotency-Replayed, X-Lovat-Cache",
      "X-Content-Type-Options": "nosniff",
    });
    let status = 500;
    let problemCode: string | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (stopping || !deps.ready()) fail(503, "service_unavailable");
      if (active >= 8) fail(429, "rate_limited");
      if (request.signal.aborted) fail(499, "request_cancelled");
      active++;
      const work = execute(id, request, params, headers).finally(() => {
        active--;
      });
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new AppProblem(504, "deadline_exceeded")),
          2000,
        );
      });
      const response = await Promise.race([work, timeout]);
      status = response.status;
      return response;
    } catch (error) {
      const problem =
        error instanceof AppProblem
          ? error
          : new AppProblem(503, "service_unavailable");
      status = problem.status;
      problemCode = problem.code;
      headers.set("Cache-Control", "no-store");
      headers.delete("ETag");
      headers.delete("Location");
      headers.set("Content-Type", "application/problem+json");
      if (status === 401) headers.set("WWW-Authenticate", "Bearer");
      if (status === 429) headers.set("Retry-After", "1");
      if (problem.code === "preview_not_ready") headers.set("Retry-After", "2");
      return new Response(
        JSON.stringify({
          type: `https://api.lovat.app/problems/${problem.code.replaceAll("_", "-")}`,
          title: problem.code.replaceAll("_", " "),
          status,
          code: problem.code,
          detail: problem.detail,
          requestId,
        }),
        { status, headers },
      );
    } finally {
      clearTimeout(timer);
      try {
        deps.telemetry?.({
          operationId: id,
          requestId,
          status,
          durationMs: performance.now() - start,
          problemCode,
        });
      } catch {
        /* Telemetry is noncritical. */
      }
    }
  }

  app.get("/health/live", () => new Response(null, { status: 204 }));
  app.get(
    "/health/ready",
    () => new Response(null, { status: !stopping && deps.ready() ? 204 : 503 }),
  );
  app.options("/v2/app/*", ({ request }) => {
    const origin = request.headers.get("origin");
    if (!origin || !deps.origins.includes(origin))
      return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origin,
        Vary: "Origin",
        "Access-Control-Allow-Methods":
          "GET, POST, PATCH, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers":
          "Authorization, X-Lovat-Session, Content-Type, Idempotency-Key, If-Match, If-None-Match, X-Lovat-Min-Revision",
        "Access-Control-Max-Age": "600",
      },
    });
  });
  for (const [id, operation] of Object.entries(operations)) {
    const path = operation.path.replace(/\{([^}]+)\}/g, ":$1");
    app.route(
      operation.method,
      path,
      ({ request, params }) => handle(id as OperationId, request, params ?? {}),
      { parse: "none" },
    );
  }
  return {
    app,
    fetch(request: Request, peer?: string) {
      if (peer) peers.set(request, peer);
      return app.fetch(request);
    },
    stopAccepting: () => {
      stopping = true;
    },
    active: () => active,
  };
}
