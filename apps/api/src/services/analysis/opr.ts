import type { Context } from "../../http/router.js";

interface ScoredAlliance {
  teams: number[];
  score: number;
}

/** Fit alliance scores as the sum of their three teams' contributions. */
export function calculateOpr(alliances: ScoredAlliance[]): Map<number, number> {
  const teams = [...new Set(alliances.flatMap((alliance) => alliance.teams))];
  const index = new Map(teams.map((team, i) => [team, i]));
  const size = teams.length;
  const matrix = teams.map(() => new Float64Array(size + 1));
  for (const { teams: alliance, score } of alliances) {
    const slots = alliance.map((team) => index.get(team)!);
    for (const i of slots) {
      for (const j of slots) matrix[i][j]++;
      matrix[i][size] += score;
    }
  }
  // A small diagonal term keeps early, underdetermined schedules solvable.
  for (let i = 0; i < size; i++) matrix[i][i] += 1e-6;
  for (let i = 0; i < size; i++) {
    for (let row = i + 1; row < size; row++) {
      const factor = matrix[row][i] / matrix[i][i];
      for (let col = i; col <= size; col++) {
        matrix[row][col] -= factor * matrix[i][col];
      }
    }
  }
  const result = new Float64Array(size);
  for (let i = size - 1; i >= 0; i--) {
    let value = matrix[i][size];
    for (let j = i + 1; j < size; j++) value -= matrix[i][j] * result[j];
    result[i] = value / matrix[i][i];
  }
  return new Map(teams.map((team, i) => [team, result[i]]));
}

export async function readEventOpr(
  db: Context["db"],
  event: string,
  team: number,
) {
  const matches = await db.match.findMany({
    where: {
      tournamentKey: event,
      status: "COMPLETED",
      competitionLevel: "QUALIFICATION",
    },
    select: {
      alliances: { select: { color: true, score: true } },
      teamSlots: { select: { alliance: true, teamNumber: true } },
    },
  });
  const alliances = matches.flatMap((match) =>
    match.alliances.flatMap(({ color, score }) => {
      const teams = match.teamSlots
        .filter((slot) => slot.alliance === color)
        .map((slot) => slot.teamNumber);
      return score !== null &&
        score >= 0 &&
        new Set(teams).size === 3 &&
        teams.length === 3
        ? [{ teams, score }]
        : [];
    }),
  );
  return calculateOpr(alliances).get(team) ?? null;
}
