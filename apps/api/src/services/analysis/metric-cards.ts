import { offseasonAnalysisFilter } from "@lovat/db";
import type { AnalysisResponse } from "@lovat/api";
import type { MetricCardTrend } from "@lovat/api/dashboard";
import type { AccessScope } from "../../auth.js";
import type { Context } from "../../http/router.js";
import { sourceFilter } from "../reports.js";
import { season2026 } from "../../metrics/season2026.js";
import { oprTrend, readEventOprMatches } from "./opr.js";

export const cardMetricIds = season2026
  .metadata()
  .filter((metric) => metric.kind === "number")
  .map((metric) => metric.id);

type Slot = {
  key: string;
  matchType: string;
  matchNumber: number;
  match: { status: string; displayOrder: number | null } | null;
};
type TeamAnalysis = AnalysisResponse["teams"][string];
const known = (metric: { value: unknown; samples: number } | undefined) =>
  metric &&
  metric.samples > 0 &&
  typeof metric.value === "number" &&
  Number.isFinite(metric.value)
    ? metric.value
    : null;

/** Use official match order, not the analysis engine's lexicographic group order.
 * Include completed unscouted matches as gaps and retain recorded zeroes. */
export function buildMetricCards(
  result: TeamAnalysis | undefined,
  slots: readonly Slot[],
  noShowKeys: readonly string[],
): Record<string, MetricCardTrend> {
  const points = new Map(
    (result?.timeline ?? []).map((point) => [point.matchKey, point.metrics]),
  );
  const noShows = new Set(noShowKeys);
  const ordered = slots
    .filter(
      (slot) =>
        slot.matchType !== "PRACTICE" &&
        (slot.match?.status === "COMPLETED" ||
          points.has(slot.key) ||
          noShows.has(slot.key)),
    )
    .sort(
      (a, b) =>
        Number(a.matchType !== "QUALIFICATION") -
          Number(b.matchType !== "QUALIFICATION") ||
        (a.match?.displayOrder ?? a.matchNumber) -
          (b.match?.displayOrder ?? b.matchNumber) ||
        a.matchNumber - b.matchNumber ||
        a.key.localeCompare(b.key, undefined, { numeric: true }),
    );
  const cards: Record<string, MetricCardTrend> = {};
  for (const id of cardMetricIds) {
    const observations = ordered.map((slot) =>
      known(points.get(slot.key)?.[id]),
    );
    cards[id] = {
      value: known(result?.metrics[id]),
      observations,
      samples: observations.filter((value) => value !== null).length,
      kind: "match",
    };
  }
  let count = 0;
  const hasAttendance = points.size > 0 || noShows.size > 0;
  const attendance = ordered.map((slot) => {
    if (noShows.has(slot.key)) count++;
    return hasAttendance ? count : null;
  });
  cards.noShows = {
    value: hasAttendance ? noShows.size : null,
    observations: attendance,
    samples: attendance.filter((value) => value !== null).length,
    kind: "cumulative",
  };
  return cards;
}

export async function readCardContext(
  ctx: Context,
  scope: AccessScope,
  event: string,
  team: number,
) {
  const visible = scope.sources.tournaments.items.includes(event);
  const where = {
    tournamentKey: event,
    teamNumber: team,
    matchType: { not: "PRACTICE" as const },
    tournament: { seasonYear: 2026 },
    ...offseasonAnalysisFilter(true),
  };
  const [slots, absences, ratingMatches] = await Promise.all([
    visible
      ? ctx.db.teamMatchData.findMany({
          where,
          select: {
            key: true,
            matchType: true,
            matchNumber: true,
            match: { select: { status: true, displayOrder: true } },
          },
        })
      : Promise.resolve([]),
    visible
      ? ctx.db.scoutReport.findMany({
          where: {
            AND: [
              sourceFilter(ctx),
              {
                training: false,
                noShow: true,
                reliability: { in: ["VERIFIED", "UNVERIFIED"] },
                teamMatchData: where,
              },
            ],
          },
          distinct: ["teamMatchKey"],
          select: { teamMatchKey: true },
        })
      : Promise.resolve([]),
    readEventOprMatches(ctx.db, event),
  ]);
  return {
    slots,
    noShows: absences.map((row) => row.teamMatchKey),
    opr: oprTrend(ratingMatches, team),
  };
}
