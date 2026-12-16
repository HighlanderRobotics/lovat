import { z } from "zod";
import type { MetricMetadata } from "@lovat/api";
import { ServiceRouter, input, user } from "../http/router.js";
import { legacyAnalysisScope } from "../auth.js";
import { season2026 } from "../metrics/season2026.js";
import { HttpError } from "../errors.js";
import type { Analyze } from "./analysis.js";
import { createTeams } from "./teams/index.js";
import { createTournaments } from "./tournaments/index.js";
import { analyzeTournamentRankings } from "./analysis/index.js";
export function registerMetricRanks(router: ServiceRouter, analyze: Analyze) {
  router.add(
    "GET",
    "/v1/analysis/tournament/:event/metric-rankings",
    "session",
    async (ctx) => {
      const event = input(
        z.string().regex(/^2026[a-zA-Z0-9_-]+$/),
        ctx.params.event,
      );
      const requested = input(
        z.string().min(1).max(2000),
        ctx.query.metrics,
      ).split(",");
      if (requested.length > 24)
        throw new HttpError(
          400,
          "TOO_MANY_METRICS",
          "Choose at most 24 metrics",
        );
      const metrics = new Map<string, MetricMetadata>();
      for (const id of requested) {
        try {
          const metric = season2026.get(id).metadata;
          if (metric.kind !== "number") throw new Error();
          metrics.set(metric.id, metric);
        } catch {
          throw new HttpError(400, "UNKNOWN_METRIC", "Unknown numeric metric");
        }
      }
      return analyzeTournamentRankings(
        createTournaments(ctx.db, createTeams(ctx.db)),
        analyze,
        legacyAnalysisScope(user(ctx)),
        { event, season: 2026, metrics: [...metrics.values()] },
      );
    },
  );
}
