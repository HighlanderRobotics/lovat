import { analysisBudget } from "../../budget.js";
import type { AnalysisRequest } from "@lovat/api";
import { games, type GameCatalog, type GamePack } from "@lovat/games";
import type { AccessScope } from "../../auth.js";
import type { MatchScouting } from "../matches/index.js";
import { createAnalysisCache, type CacheStore } from "../../cache.js";
import { HttpError } from "../../errors.js";
import { selectAnalysisSources } from "./scope.js";
export { analyzeTournamentRankings } from "./ranking.js";
export { restrictToTournament } from "./scope.js";

export function createAnalysisService(
  matches: MatchScouting,
  store?: CacheStore,
  catalog: GameCatalog = games,
) {
  const caches = new Map<GamePack, ReturnType<typeof createAnalysisCache>>();
  return async (scope: AccessScope, request: AnalysisRequest) => {
    const game = catalog.get(request.season, request.gameVersion);
    let definitions;
    try {
      definitions = game.metrics.resolve(request.metrics);
    } catch {
      throw new HttpError(
        400,
        "UNKNOWN_METRIC",
        "One or more metrics are unknown",
      );
    }
    const effective = selectAnalysisSources(scope, request.sources);
    if (
      Object.values(effective.sources).some(
        (source) => source.mode === "INCLUDE" && !source.items.length,
      ) ||
      request.matchKeys?.length === 0 ||
      request.reliability?.length === 0
    ) {
      return game.analyze([], request);
    }

    const compute = () =>
      analysisBudget(async () => {
        const required = new Set(
          definitions.flatMap(({ metadata }) => metadata.requires),
        );
        if (matches.streamReports)
          return game.analyzeStream(
            matches.streamReports(effective, request, required),
            request,
          );
        const reports = await matches.loadReports(effective, request, required);
        return game.analyze(reports, request);
      });
    if (!store) return compute();
    let cached = caches.get(game);
    if (!cached) {
      cached = createAnalysisCache(
        store,
        (ids) =>
          game.descriptor.id +
          "@" +
          game.descriptor.version +
          ":" +
          game.metrics
            .resolve(ids)
            .map(
              (definition) =>
                definition.metadata.id + "@" + definition.metadata.version,
            )
            .sort()
            .join(","),
      );
      caches.set(game, cached);
    }
    return cached(effective, request, compute);
  };
}
