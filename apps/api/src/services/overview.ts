import { z } from "zod";
import { overviewStatisticsSchema } from "@lovat/api/dashboard";
import { legacyAnalysisScope } from "../auth.js";
import type { Analyze } from "./analysis.js";
import { ServiceRouter, input, user, positive } from "../http/router.js";
import { restrictToTournament } from "./analysis/scope.js";
import { readEventOpr } from "./analysis/opr.js";
import {
  buildMetricCards,
  cardMetricIds,
  readCardContext,
} from "./analysis/metric-cards.js";
export function provisionalXP(values: readonly number[]) {
  const recent = values.filter(Number.isFinite).slice(-3).reverse();
  const weights = [0.5, 0.3, 0.2];
  const sum = recent.reduce((total, value, i) => total + value * weights[i], 0);
  return recent.length
    ? sum / weights.slice(0, recent.length).reduce((a, b) => a + b, 0)
    : null;
}
export function registerOverview(
  router: ServiceRouter,
  analyze: Analyze,
  epa: (team: number, event: string) => Promise<number | null>,
) {
  router.add(
    "GET",
    "/v1/analysis/overview/team/:team",
    "session",
    async (ctx) => {
      const team = input(positive, ctx.params.team),
        event = input(
          z.string().regex(/^2026[a-zA-Z0-9_-]+$/),
          ctx.query.tournamentKey,
        );
      const scope = restrictToTournament(legacyAnalysisScope(user(ctx)), event);
      const visible = scope.sources.tournaments.items.length > 0;
      const includeCards = ctx.query.metricCards === "true";
      const [scouting, rating, expected, cardContext] = await Promise.all([
        visible
          ? analyze(scope, {
              teams: [team],
              metrics: includeCards
                ? cardMetricIds
                : [
                    "rawLovatScore",
                    "totalPoints",
                    "autoPoints",
                    "teleopPoints",
                  ],
              season: 2026,
              timeline: true,
            })
          : Promise.resolve(null),
        includeCards
          ? Promise.resolve(null)
          : readEventOpr(ctx.db, event, team),
        epa(team, event).catch(() => null),
        includeCards
          ? readCardContext(ctx, scope, event, team)
          : Promise.resolve(null),
      ]);
      const result = scouting?.teams[String(team)];
      const number = (id: string) => {
        const metric = result?.metrics[id];
        return metric && metric.samples > 0 && typeof metric.value === "number"
          ? metric.value
          : null;
      };
      const recent = (result?.timeline ?? []).flatMap((row) => {
        const value = row.metrics.totalPoints;
        return value && value.samples > 0 && typeof value.value === "number"
          ? [value.value]
          : [];
      });
      return overviewStatisticsSchema.parse({
        team,
        tournamentKey: event,
        rawLovatScore: number("rawLovatScore"),
        adjustedLovatScore: number("totalPoints"),
        opr: cardContext ? cardContext.opr.value : rating,
        averageTotal: number("totalPoints"),
        averageAuto: number("autoPoints"),
        averageTeleop: number("teleopPoints"),
        epa: expected,
        xp: provisionalXP(recent),
        xpMethod: "recent-three-adjusted-50-30-20-v1",
        provisionalXP: true,
        ...(cardContext
          ? {
              metricCards: {
                ...buildMetricCards(
                  result,
                  cardContext.slots,
                  cardContext.noShows,
                ),
                opr: cardContext.opr,
              },
            }
          : {}),
      });
    },
  );
}
