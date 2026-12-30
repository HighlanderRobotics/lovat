import type { PrismaClient } from "@lovat/db";
import {
  games,
  type GameCatalog,
  type StoredGameReport,
} from "@lovat/analysis";
import { createReports } from "./services/reports/index.js";
import { createMatches, type MatchScouting } from "./services/matches/index.js";
import type { AuthRepository } from "./auth.js";
export { loadDetailedReports } from "./gameAdapters/2026.js";
export function createRepository(
  db: PrismaClient,
  catalog: GameCatalog = games,
): MatchScouting & AuthRepository {
  const matches = createMatches(createReports(db, catalog));
  return {
    async loadReports(scope, request, requires) {
      const rows: StoredGameReport[] = [];
      for await (const report of matches.scouting(scope, request, requires))
        rows.push(report);
      return rows;
    },
    userById: (id) =>
      db.user.findUnique({
        where: { id },
        select: {
          id: true,
          teamNumber: true,
          role: true,
          teamSourceRule: true,
          tournamentSourceRule: true,
          team: { select: { emailVerified: true } },
        },
      }),
    streamReports: matches.scouting,
  };
}
