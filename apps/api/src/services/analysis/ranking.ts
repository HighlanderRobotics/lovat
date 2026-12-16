import type {
  AnalysisRequest,
  AnalysisResponse,
  MetricMetadata,
} from "@lovat/api";
import type { AccessScope } from "../../auth.js";
import type { createTournaments } from "../tournaments/index.js";
import { restrictToTournament } from "./scope.js";

export async function analyzeTournamentRankings(
  tournaments: Pick<ReturnType<typeof createTournaments>, "participants">,
  analyze: (
    scope: AccessScope,
    request: AnalysisRequest,
  ) => Promise<AnalysisResponse>,
  scope: AccessScope,
  input: { event: string; season: number; metrics: readonly MetricMetadata[] },
) {
  const selected = restrictToTournament(scope, input.event);
  const getRankings = (
    rows: (metric: MetricMetadata) => ReturnType<typeof rankTeams>,
  ) => ({
    metrics: Object.fromEntries(
      input.metrics.map((metric) => [metric.id, rows(metric)]),
    ),
  });
  if (
    !selected.sources.tournaments.items.length ||
    (selected.sources.teams.mode === "INCLUDE" &&
      !selected.sources.teams.items.length)
  ) {
    return getRankings(() => []);
  }

  const roster = await tournaments.participants(input.event);
  if (!roster.length) return getRankings(() => []);

  const data = await analyze(selected, {
    teams: roster.map(({ teamNumber }) => teamNumber),
    metrics: input.metrics.map(({ id }) => id),
    season: input.season,
    timeline: false,
  });
  return getRankings(({ id, rankingDirection }) =>
    rankTeams(roster, data, id, rankingDirection),
  );
}

export function rankTeams(
  roster: readonly { teamNumber: number; name: string }[],
  data: AnalysisResponse,
  metric: string,
  direction: "ascending" | "descending" = "descending",
) {
  const rows = roster.flatMap(({ teamNumber, name }) => {
    const result = data.teams[String(teamNumber)]?.metrics[metric];
    if (
      !result ||
      result.samples === 0 ||
      typeof result.value !== "number" ||
      !Number.isFinite(result.value)
    ) {
      return [];
    }

    return [{ team: teamNumber, name, value: result.value }];
  });

  rows.sort(
    (a, b) =>
      (direction === "ascending" ? a.value - b.value : b.value - a.value) ||
      a.team - b.team,
  );

  let rank = 0;
  return rows.map((row, index) => {
    if (row.value !== rows[index - 1]?.value) {
      rank = index + 1;
    }
    return { ...row, rank };
  });
}
