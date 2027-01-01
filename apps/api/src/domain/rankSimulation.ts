import { rankingPoints2026, rules2026 } from "@lovat/analysis/2026";
import type { AnalysisResponse } from "@lovat/api";
import type { RankSimulationData, RankSimulationMatch } from "@lovat/contracts";
import { prediction } from "./prediction.js";

type MatchInput = {
  key: string;
  matchNumber: number;
  status: string;
  winningAlliance: string | null;
  teamSlots: {
    teamNumber: number;
    alliance: string | null;
    surrogate?: boolean | null;
    disqualified?: boolean | null;
  }[];
  alliances: { color: string; score: number | null; scoreBreakdown: unknown }[];
};

function score(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}
function officialPoints(breakdown: unknown): number | null {
  const rp =
    breakdown && typeof breakdown === "object" && "rp" in breakdown
      ? score(breakdown.rp)
      : null;
  return rp !== null && Number.isInteger(rp) ? rp : null;
}

/** Return the exact historical results and one set of forecasts, rather than
 * asking the API to recompute the entire event on every scenario edit. */
export function rankSimulationData(
  eventId: string,
  matches: readonly MatchInput[],
  data: AnalysisResponse,
): RankSimulationData {
  const result: RankSimulationMatch[] = [];
  for (const match of matches) {
    if (match.status === "CANCELED") continue;
    const surrogateTeams = match.teamSlots
      .filter((s) => s.surrogate)
      .map((s) => s.teamNumber);
    const disqualifiedTeams = match.teamSlots
      .filter((s) => s.disqualified)
      .map((s) => s.teamNumber);
    const redTeams = match.teamSlots
      .filter((s) => s.alliance === "RED")
      .map((s) => s.teamNumber);
    const blueTeams = match.teamSlots
      .filter((s) => s.alliance === "BLUE")
      .map((s) => s.teamNumber);
    if (
      redTeams.length !== 3 ||
      blueTeams.length !== 3 ||
      new Set([...redTeams, ...blueTeams]).size !== 6
    )
      continue;
    const completed = match.status === "COMPLETED";
    const redResult = match.alliances.find((a) => a.color === "RED");
    const blueResult = match.alliances.find((a) => a.color === "BLUE");
    const redScore = score(redResult?.score);
    const blueScore = score(blueResult?.score);
    if (completed) {
      const outcome =
        match.winningAlliance === "RED"
          ? "red"
          : match.winningAlliance === "BLUE"
            ? "blue"
            : redScore !== null && blueScore !== null && redScore === blueScore
              ? "tie"
              : null;
      result.push({
        key: match.key,
        number: match.matchNumber,
        completed,
        outcome,
        surrogateTeams,
        disqualifiedTeams,
        red: {
          teams: redTeams,
          score: redScore,
          rankingPoints: officialPoints(redResult?.scoreBreakdown),
        },
        blue: {
          teams: blueTeams,
          score: blueScore,
          rankingPoints: officialPoints(blueResult?.scoreBreakdown),
        },
      });
      continue;
    }
    const numbers = [...redTeams, ...blueTeams];
    const values = numbers.map((team) => {
      const metric = data.teams[String(team)]?.metrics.totalPoints;
      return metric && metric.samples > 0 ? score(metric.value) : null;
    });
    const histories = numbers.map((team) =>
      (data.teams[String(team)]?.timeline ?? []).flatMap((point) => {
        const value = score(point.metrics.totalPoints?.value);
        return value === null ? [] : [value];
      }),
    );
    const modeled =
      histories.every((series) => series.length >= 2) &&
      values.every((value) => value !== null);
    const predicted = modeled ? prediction(histories) : null;
    // Preserve the existing Lovat forecast's deterministic win selection and
    // score-based bonus approximation. A truly equal forecast is a tie.
    const outcome = predicted
      ? Math.abs(predicted.redWinning - predicted.blueWinning) < 1e-6
        ? "tie"
        : predicted.winningAlliance === 0
          ? "red"
          : "blue"
      : null;
    const side = (teams: number[], teamScores: (number | null)[]) => {
      const projected = teamScores.every((value) => value !== null)
        ? teamScores.reduce<number>((sum, value) => sum + (value ?? 0), 0)
        : null;
      return {
        teams,
        score:
          projected === null
            ? null
            : projected * rules2026.ranking.forecastScale,
        rankingPoints:
          projected === null ? null : rankingPoints2026(projected, "loss"),
      };
    };
    result.push({
      key: match.key,
      number: match.matchNumber,
      completed,
      outcome,
      surrogateTeams,
      disqualifiedTeams,
      red: side(redTeams, values.slice(0, 3)),
      blue: side(blueTeams, values.slice(3)),
    });
  }
  return {
    season: 2026,
    eventId,
    matches: result.sort((a, b) => a.number - b.number),
  };
}
