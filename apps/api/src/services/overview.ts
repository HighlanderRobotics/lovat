import { z } from "zod";
import { overviewStatisticsSchema } from "@lovat/api/dashboard";
import { legacyAnalysisScope } from "../auth.js";
import type { OfficialReader } from "../official.js";
import type { Analyze } from "./analysis.js";
import { ServiceRouter, input, user, positive } from "../http/router.js";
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
  official: OfficialReader,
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
      const scope = legacyAnalysisScope(user(ctx)),
        rule = scope.sources.tournaments;
      const visible =
        rule.mode === "INCLUDE"
          ? rule.items.includes(event)
          : !rule.items.includes(event);
      const [scouting, oprs, expected] = await Promise.all([
        visible
          ? analyze(
              {
                ...scope,
                sources: {
                  ...scope.sources,
                  tournaments: { mode: "INCLUDE", items: [event] },
                },
              },
              {
                teams: [team],
                metrics: ["rawLovatScore", "totalPoints"],
                season: 2026,
                timeline: true,
              },
            )
          : Promise.resolve(null),
        official(
          event,
          "oprs",
          z.object({
            oprs: z.record(z.string(), z.number().finite()).nullable(),
          }),
        ).catch(() => null),
        epa(team, event).catch(() => null),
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
        opr: oprs?.oprs?.["frc" + team] ?? null,
        epa: expected,
        xp: provisionalXP(recent),
        xpMethod: "recent-three-adjusted-50-30-20-v1",
        provisionalXP: true,
      });
    },
  );
}
