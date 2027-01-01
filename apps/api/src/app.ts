import { Elysia } from "elysia";
import { randomUUID } from "node:crypto";
import {
  routes,
  type AnalysisRequest,
  type AnalysisResponse,
} from "@lovat/api";
import { games, type GameCatalog } from "@lovat/analysis";
import type { AccessScope, Authenticate } from "./auth.js";
import type { MatchScouting } from "./services/matches/index.js";
import { createAnalysisService } from "./services/analysis/index.js";
import { HttpError, publicError } from "./errors.js";
import { dispatch, type ServiceDependencies } from "./http/dispatch.js";
import { readServicePayload } from "./http/payload.js";
import { Reply } from "./http/router.js";

const legacyProbePaths = { live: "/live", ready: "/ready" } as const;
export const legacyProbeEndpoints = Object.values(legacyProbePaths).map(
  (path) => ({
    method: "GET",
    path,
    policy: "public",
    module: "apps/api/src/app.ts",
  }),
);

export interface Dependencies {
  gameCatalog?: GameCatalog;
  analyze?: (
    scope: AccessScope,
    request: AnalysisRequest,
  ) => Promise<AnalysisResponse>;
  services?: ServiceDependencies;
  authenticate: Authenticate;
  repository: MatchScouting;
  ready: () => Promise<boolean>;
  origins?: readonly string[];
  maxConcurrent?: number;
  log?: (event: {
    requestId: string;
    route: string;
    status: number;
    durationMs: number;
  }) => void;
}
function errorResponse(error: unknown) {
  const failure = publicError(error);
  return Response.json(
    {
      code: failure.code,
      message: failure.message,
      displayError: failure.message,
    },
    { status: failure.status },
  );
}

export function createApi(deps: Dependencies) {
  const catalog = deps.gameCatalog ?? games;
  const analyze =
    deps.analyze ?? createAnalysisService(deps.repository, undefined, catalog);
  const app = new Elysia({ strictPath: false });
  const peers = new WeakMap<Request, string>();
  const routeNames = new WeakMap<Request, string>();
  let draining = false;
  let active = 0;

  app.onError(({ code, error }) =>
    errorResponse(
      code === "NOT_FOUND"
        ? new HttpError(404, "NOT_FOUND", "Route not found")
        : error,
    ),
  );
  app.wrap((handler) => async (incoming: Request) => {
    const handle = handler as unknown as (
      request: Request,
    ) => Response | Promise<Response>;
    const head = incoming.method === "HEAD";
    const request = head
      ? new Request(incoming.url, {
          headers: incoming.headers,
          signal: incoming.signal,
        })
      : incoming;
    if (head) {
      const peer = peers.get(incoming);
      if (peer) peers.set(request, peer);
    }
    const requestId = randomUUID();
    const started = performance.now();
    const headers = new Headers({
      "X-Request-ID": requestId,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    let admitted = false;
    let response: Response;
    try {
      const origin = request.headers.get("origin");
      if (origin) {
        if (!deps.origins?.includes(origin)) {
          throw new HttpError(
            403,
            "ORIGIN_NOT_ALLOWED",
            "Origin is not allowed",
          );
        }

        headers.set("Access-Control-Allow-Origin", origin);
        headers.set("Vary", "Origin");
        headers.set("Access-Control-Expose-Headers", "ETag, X-Request-ID");
      }

      const pathname = new URL(request.url).pathname.replace(/\/$/, "");
      if (request.method === "OPTIONS") {
        headers.set(
          "Access-Control-Allow-Methods",
          "GET, POST, PUT, PATCH, DELETE",
        );
        headers.set(
          "Access-Control-Allow-Headers",
          "Authorization, Content-Type, If-Match, Idempotency-Key, X-Team-Code, X-Scouter-Uuid, X-Device-Id, X-Timestamp, X-Signature, X-Lovat-Team-Context",
        );
        response = new Response(null, { status: 204 });
      } else if (
        request.method === "GET" &&
        (pathname === "/health/live" || pathname === legacyProbePaths.live)
      ) {
        routeNames.set(request, pathname);
        response = Response.json({
          status: pathname === legacyProbePaths.live ? "live" : "ok",
        });
      } else if (
        request.method === "GET" &&
        pathname === legacyProbePaths.ready &&
        (draining || active >= (deps.maxConcurrent ?? 4))
      ) {
        routeNames.set(request, legacyProbePaths.ready);
        response = Response.json({ status: "not_ready" }, { status: 503 });
      } else {
        if (draining || active >= (deps.maxConcurrent ?? 4)) {
          throw new HttpError(
            503,
            "UNAVAILABLE",
            "Service is busy or draining",
          );
        }

        active++;
        admitted = true;
        response = await handle(request);
      }
    } catch (error) {
      response = errorResponse(error);
    } finally {
      if (admitted) active--;
    }

    try {
      deps.log?.({
        requestId,
        route: routeNames.get(request) ?? "unmatched",
        status: response.status,
        durationMs: performance.now() - started,
      });
    } catch {
      /* Optional telemetry must not break a request. */
    }

    const responseHeaders = new Headers(response.headers);
    for (const [name, value] of headers) {
      responseHeaders.set(name, value);
    }

    if (head) await response.body?.cancel();
    return new Response(head ? null : response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  });

  app.get("/health/ready", async ({ request }) => {
    routeNames.set(request, "/health/ready");
    const ready = await deps.ready();
    return Response.json(
      { status: ready ? "ok" : "unavailable" },
      { status: ready ? 200 : 503 },
    );
  });
  app.get(legacyProbePaths.ready, async ({ request }) => {
    routeNames.set(request, legacyProbePaths.ready);
    const ready = await deps.ready();
    return Response.json(
      { status: ready ? "ready" : "not_ready" },
      { status: ready ? 200 : 503 },
    );
  });
  // Domain modules only declare endpoints. The bounded reader owns raw request bodies.
  if (deps.services) {
    const services = deps.services;
    for (const endpoint of services.router.endpoints) {
      app.route(
        endpoint.method,
        endpoint.path,
        async ({ request, params: rawParams }) => {
          routeNames.set(request, endpoint.path);
          const url = new URL(request.url);
          let params: Record<string, string>;
          try {
            for (const segment of url.pathname.split("/"))
              decodeURIComponent(segment);
            params = Object.fromEntries(
              Object.entries(rawParams ?? {}).map(([key, value]) => [
                key,
                String(value),
              ]),
            );
          } catch {
            throw new HttpError(400, "INVALID_PATH", "Invalid URL encoding");
          }
          const payload = await readServicePayload(request);
          const value = await dispatch(
            services,
            { endpoint, params },
            {
              ...payload,
              headers: Object.fromEntries(request.headers),
              query: Object.fromEntries(url.searchParams),
              method: request.method,
              path: url.pathname + url.search,
              remoteAddress: peers.get(request),
            },
          );
          const reply = value instanceof Reply ? value : new Reply(value);
          const isText = typeof reply.body === "string";
          return new Response(
            isText ? (reply.body as string) : JSON.stringify(reply.body),
            {
              status: reply.status,
              headers: {
                "Content-Type": isText
                  ? "text/plain; charset=utf-8"
                  : "application/json; charset=utf-8",
                ...reply.headers,
              },
            },
          );
        },
        { parse: "none" },
      );
    }
  }
  app.get(routes.games.path, ({ request }) => {
    routeNames.set(request, routes.games.path);
    return Response.json(routes.games.output.parse(catalog.list()));
  });
  app.get(routes.metrics.path, async ({ request }) => {
    routeNames.set(request, routes.metrics.path);
    await deps.authenticate(
      request.headers.get("authorization") ?? undefined,
      request.headers.get("x-lovat-team-context") ?? undefined,
    );
    const query = new URL(request.url).searchParams;
    const selection = routes.metrics.input.safeParse(
      Object.fromEntries(
        [...new Set(query.keys())].map((name) => [name, query.get(name)]),
      ),
    );

    if (!selection.success) {
      throw new HttpError(400, "INVALID_REQUEST", "Invalid game selection");
    }

    const game = catalog.get(
      selection.data.season ?? 2026,
      selection.data.gameVersion,
    );
    return Response.json(routes.metrics.output.parse(game.metrics.metadata()));
  });
  app.post(
    routes.analyze.path,
    async ({ request }) => {
      routeNames.set(request, routes.analyze.path);
      const scope = await deps.authenticate(
        request.headers.get("authorization") ?? undefined,
        request.headers.get("x-lovat-team-context") ?? undefined,
      );
      const { body } = await readServicePayload(request, 64 * 1024, true);
      const parsed = routes.analyze.input.safeParse(body);
      if (!parsed.success)
        throw new HttpError(
          400,
          "INVALID_REQUEST",
          "Invalid request parameters",
        );
      const input = parsed.data;
      const game = catalog.get(input.season, input.gameVersion);
      try {
        game.metrics.resolve(input.metrics);
      } catch {
        throw new HttpError(
          400,
          "UNKNOWN_METRIC",
          "One or more metrics are unknown",
        );
      }
      const output = await analyze(scope, input);
      for (const team of Object.values(output.teams)) {
        for (const result of [
          team.metrics,
          ...(team.timeline?.map((match) => match.metrics) ?? []),
        ]) {
          for (const [id, metric] of Object.entries(result)) {
            const precision = game.metrics.get(id).metadata.precision;
            const round = (value: unknown): unknown =>
              typeof value === "number"
                ? Number(value.toFixed(precision))
                : Array.isArray(value)
                  ? value.map(round)
                  : value && typeof value === "object"
                    ? Object.fromEntries(
                        Object.entries(value).map(([key, child]) => [
                          key,
                          round(child),
                        ]),
                      )
                    : value;
            metric.value = round(metric.value) as typeof metric.value;
          }
        }
      }
      return Response.json(routes.analyze.output.parse(output));
    },
    { parse: "none" },
  );
  for (const route of [routes.submitGameReport, routes.predictGame]) {
    if (
      deps.services?.router.endpoints.some(
        (endpoint) =>
          endpoint.method === "POST" && endpoint.path === route.path,
      )
    )
      continue;
    app.post(
      route.path,
      ({ request }) => {
        routeNames.set(request, route.path);
        throw new HttpError(
          503,
          "REPORT_SERVICE_UNAVAILABLE",
          "Report storage is unavailable",
        );
      },
      { parse: "none" },
    );
  }
  return {
    app: app.compile(),
    fetch(request: Request, remoteAddress?: string) {
      if (remoteAddress) peers.set(request, remoteAddress);
      return app.fetch(request);
    },
    drain: () => {
      draining = true;
    },
  };
}
