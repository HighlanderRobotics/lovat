import type { PrismaClient } from "@lovat/db";
import { HttpError } from "../../errors.js";
import type { createTeams } from "../teams/index.js";

export function createTournaments(
  db: PrismaClient,
  teams: ReturnType<typeof createTeams>,
) {
  return {
    async participants(event: string) {
      const rows = await db.teamTournament.findMany({
        where: { tournamentKey: event },
        select: { teamNumber: true },
        take: 101,
        orderBy: { teamNumber: "asc" },
      });

      if (rows.length > 100) {
        throw new HttpError(
          422,
          "ROSTER_TOO_LARGE",
          "Rankings support up to 100 event teams",
        );
      }

      const [names, builds] = await Promise.all([
        teams.names(rows.map(({ teamNumber }) => teamNumber)),
        db.eventRobotBuild.findMany({
          where: { tournamentKey: event },
          select: { teamNumber: true, displayName: true },
        }),
      ]);
      const labels = new Map(
        builds.map((row) => [row.teamNumber, row.displayName]),
      );
      return rows.map(({ teamNumber }) => ({
        teamNumber,
        name:
          labels.get(teamNumber) ?? names.get(teamNumber) ?? String(teamNumber),
      }));
    },
  };
}
