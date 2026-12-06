import { z } from "zod";
import { ServiceRouter, input, user } from "../http/router.js";
import { legacyAnalysisScope } from "../auth.js";
import { season2026 } from "../metrics/season2026.js";
import { HttpError } from "../errors.js";
import type { Analyze } from "./analysis.js";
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
      const metrics = [
        ...new Set(
          requested.map((id) => {
            try {
              const m = season2026.get(id).metadata;
              if (m.kind !== "number") throw Error();
              return m.id;
            } catch {
              throw new HttpError(
                400,
                "UNKNOWN_METRIC",
                "Unknown numeric metric",
              );
            }
          }),
        ),
      ];
      const scope = legacyAnalysisScope(user(ctx)),
        rule = scope.sources.tournaments;
      const visible =
        rule.mode === "INCLUDE"
          ? rule.items.includes(event)
          : !rule.items.includes(event);
      const roster = await ctx.db.teamTournament.findMany({
        where: { tournamentKey: event },
        select: { teamNumber: true, team: { select: { name: true } } },
        take: 101,
        orderBy: { teamNumber: "asc" },
      });
      if (roster.length > 100)
        throw new HttpError(
          422,
          "ROSTER_TOO_LARGE",
          "Rankings support up to 100 event teams",
        );
      if (!visible || !roster.length)
        return { metrics: Object.fromEntries(metrics.map((m) => [m, []])) };
      const data = await analyze(
        {
          ...scope,
          sources: {
            ...scope.sources,
            tournaments: { mode: "INCLUDE", items: [event] },
          },
        },
        {
          teams: roster.map((r) => r.teamNumber),
          metrics,
          season: 2026,
          timeline: false,
        },
      );
      return {
        metrics: Object.fromEntries(
          metrics.map((id) => {
            const rows = roster
              .flatMap((team) => {
                const value = data.teams[String(team.teamNumber)]?.metrics[id];
                return value &&
                  value.samples > 0 &&
                  typeof value.value === "number"
                  ? [
                      {
                        team: team.teamNumber,
                        name: team.team.name,
                        value: value.value,
                      },
                    ]
                  : [];
              })
              .sort((a, b) => b.value - a.value || a.team - b.team);
            let rank = 0;
            return [
              id,
              rows.map((row, i) => {
                if (!i || row.value !== rows[i - 1].value) rank = i + 1;
                return { ...row, rank };
              }),
            ];
          }),
        ),
      };
    },
  );
}
