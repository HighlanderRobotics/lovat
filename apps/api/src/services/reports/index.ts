import type { AnalysisRequest } from "@lovat/api";
import type { PrismaClient } from "@lovat/db";
import {
  games,
  type GameCatalog,
  type StoredGameReport,
} from "@lovat/analysis";
import { legacyAnalysisInput } from "@lovat/analysis/2026";
import type { AccessScope } from "../../auth.js";
import { createLegacy2026Repository } from "../../gameAdapters/2026.js";
import { streamGameReports } from "../../gameStorage.js";

export type ReadObservations = (
  scope: AccessScope,
  request: AnalysisRequest,
  requires: ReadonlySet<string>,
) => AsyncIterable<StoredGameReport>;

export function createReports(db: PrismaClient, catalog: GameCatalog = games) {
  const legacy = createLegacy2026Repository(db);
  const readers = new Map<string, ReadObservations>([
    [
      "frc-2026:1",
      async function* (scope, request, requires) {
        for await (const report of legacy.streamReports(
          scope,
          request,
          requires,
        )) {
          yield legacyAnalysisInput(report);
        }
      },
    ],
  ]);

  const observations: ReadObservations = (scope, request, requires) => {
    const game = catalog.get(request.season, request.gameVersion);
    const legacyReader = readers.get(
      game.descriptor.id + ":" + game.descriptor.version,
    );
    return legacyReader
      ? legacyReader(scope, request, requires)
      : streamGameReports(db, scope, request, game);
  };

  return { observations };
}
