import type { AnalysisResponse } from "@lovat/api";
import type { OperationOutput } from "@lovat/contracts";

type Row = OperationOutput<"picklists.preview">["rows"][number];

export function scorePicklist(
  roster: Pick<Row, "teamNumber" | "teamId" | "name">[],
  analysis: AnalysisResponse["teams"],
  weights: {
    metricId: string;
    weight: number;
    direction: "ascending" | "descending";
  }[],
): Row[] {
  const normalized = new Map<string, Map<number, number>>();
  const sum = weights.reduce((total, metric) => total + metric.weight, 0);
  for (const metric of weights) {
    const points = roster.flatMap(({ teamNumber }) => {
      const value = analysis[String(teamNumber)]?.metrics[metric.metricId];
      return value?.samples &&
        typeof value.value === "number" &&
        Number.isFinite(value.value)
        ? [{ teamNumber, value: value.value }]
        : [];
    });
    points.sort((a, b) => a.value - b.value);
    const perTeam = new Map<number, number>();
    let from = 0;
    while (from < points.length) {
      let to = from + 1;
      while (to < points.length && points[to].value === points[from].value)
        to++;
      const percentile =
        points.length === 1 ? 0.5 : (from + to - 1) / (2 * (points.length - 1));
      for (const point of points.slice(from, to)) {
        perTeam.set(
          point.teamNumber,
          metric.direction === "ascending" ? 1 - percentile : percentile,
        );
      }
      from = to;
    }
    normalized.set(metric.metricId, perTeam);
  }
  const candidates = roster.map((team) => {
    const missingMetricIds: string[] = [];
    let weighted = 0;
    for (const metric of weights) {
      const value = normalized.get(metric.metricId)!.get(team.teamNumber);
      if (value === undefined) missingMetricIds.push(metric.metricId);
      else weighted += value * metric.weight;
    }
    return {
      ...team,
      missingMetricIds,
      score: missingMetricIds.length ? null : (100 * weighted) / sum,
    };
  });
  candidates.sort(
    (a, b) =>
      (b.score ?? -1) - (a.score ?? -1) ||
      a.teamNumber - b.teamNumber ||
      a.teamId.localeCompare(b.teamId),
  );
  return candidates.map((candidate, index) => ({
    ...candidate,
    position: index + 1,
    scoreStatus: candidate.score === null ? "insufficient_data" : "complete",
  }));
}
