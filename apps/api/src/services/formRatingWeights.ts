import {
  customMetricIdSchema,
  formRatingMetrics,
  type CustomRatingMetric,
} from "@lovat/api/dashboard";
import { accessScope } from "../auth.js";
import { HttpError } from "../errors.js";
import { input, user, type Context } from "../http/router.js";
import { restrictToTournament } from "./analysis/scope.js";
import { fullForm } from "./formResponses.js";

export type CustomWeight = { id: string; weight: number };
type Slot = { teamNumber: number; matchNumber: number; matchType: string };
export async function authorizedFormRatings(
  ctx: Context,
  event: string,
  slots: readonly Slot[],
  weights: readonly CustomWeight[],
) {
  const actor = user(ctx);
  const scope = restrictToTournament(accessScope(actor), event);
  if (
    !scope.sources.tournaments.items.includes(event) ||
    (scope.sources.teams.mode === "INCLUDE"
      ? !scope.sources.teams.items.includes(scope.teamNumber)
      : scope.sources.teams.items.includes(scope.teamNumber))
  )
    throw new HttpError(
      403,
      "SOURCE_NOT_ALLOWED",
      "The selected sources do not include this event and your workspace.",
    );
  const formIds = [
    ...new Set(
      weights.map(({ id }) => {
        try {
          return input(customMetricIdSchema, JSON.parse(id))[0];
        } catch {
          throw new HttpError(
            400,
            "INVALID_CUSTOM_METRIC",
            "Invalid form metric identity",
          );
        }
      }),
    ),
  ];
  const rows = await ctx.db.dashboardResource.findMany({
    where: {
      teamNumber: scope.teamNumber,
      kind: "forms",
      deleted: false,
      id: { in: formIds },
      OR:
        actor.role === "SCOUTING_LEAD"
          ? [{ private: false }, { ownerId: actor.id }]
          : [{ private: false }],
    },
    select: { payload: true },
  });
  const forms = await Promise.all(
    rows.map((row) => fullForm(ctx.db, scope.teamNumber, row.payload)),
  );
  const roster = await ctx.db.teamTournament.findMany({
    where: { tournamentKey: event },
    select: { teamNumber: true },
  });
  const teams = new Set(roster.map((row) => row.teamNumber));
  const matches = new Map<string, Set<number>>();
  for (const slot of slots) {
    if (slot.matchType !== "QUALIFICATION" && slot.matchType !== "ELIMINATION")
      continue;
    teams.add(slot.teamNumber);
    const key =
      event +
      "_" +
      (slot.matchType === "QUALIFICATION" ? "qm" : "em") +
      slot.matchNumber;
    const numbers = matches.get(key) ?? new Set<number>();
    numbers.add(slot.teamNumber);
    matches.set(key, numbers);
  }
  const available = new Map(
    formRatingMetrics({ event, teams, matches }, forms).map((metric) => [
      metric.id,
      metric,
    ]),
  );
  return weights.map((weight) => {
    const metric = available.get(weight.id);
    if (!metric)
      throw new HttpError(
        400,
        "CUSTOM_METRIC_UNAVAILABLE",
        "A selected form rating is unavailable at this event.",
      );
    return { ...weight, metric };
  });
}

export function customWeightStats(
  metrics: readonly {
    id: string;
    weight: number;
    metric: CustomRatingMetric;
  }[],
  teams: readonly number[],
) {
  return metrics.map(({ id, weight, metric }) => {
    const observations = teams.flatMap((team) => {
      const value = metric.teams.get(team);
      return value ? [value.mean] : [];
    });
    const mean =
      observations.reduce((sum, n) => sum + n, 0) / observations.length;
    const sd = Math.sqrt(
      observations.reduce((sum, n) => sum + (n - mean) ** 2, 0) /
        observations.length,
    );
    return { id, weight, metric, mean, sd };
  });
}
export function customWeightForTeam(
  stats: ReturnType<typeof customWeightStats>,
  team: number,
) {
  const values = stats.flatMap((item) => {
    const observation = item.metric.teams.get(team);
    if (!observation) return [];
    // Equal ratings are neutral, including all-zero ratings.
    const score = item.sd > 0 ? (observation.mean - item.mean) / item.sd : 0;
    return [
      {
        type: "custom:" + item.id,
        score,
        weighted: score * item.weight,
        observations: observation.observations,
        matches: observation.matches,
      },
    ];
  });
  return {
    complete: values.length === stats.length,
    unweighted: values.map((value) => ({
      type: value.type,
      result: value.score,
    })),
    breakdown: values.map((value) => ({
      type: value.type,
      result: value.weighted,
    })),
    flags: values.flatMap((value) => [
      { type: value.type + ":observations", result: value.observations },
      { type: value.type + ":matches", result: value.matches },
    ]),
  };
}
