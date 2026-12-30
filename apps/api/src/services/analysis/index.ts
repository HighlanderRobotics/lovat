import { analysisBudget } from "../../budget.js";
import type { AnalysisRequest } from "@lovat/api";
import { games, type GameCatalog, type GamePack } from "@lovat/analysis";
import type { AccessScope } from "../../auth.js";
import type { MatchScouting } from "../matches/index.js";
import {
  createMetricCache,
  type MetricCacheStore,
  type MetricCacheObservation,
} from "../../metric-cache.js";
import { HttpError } from "../../errors.js";
import { selectAnalysisSources } from "./scope.js";
export { analyzeTournamentRankings } from "./ranking.js";
export { restrictToTournament } from "./scope.js";

export function createAnalysisService(
  matches: MatchScouting,
  store?: MetricCacheStore,
  catalog: GameCatalog = games,
  observe?: (event: MetricCacheObservation) => void,
) {
  const caches = new Map<GamePack, ReturnType<typeof createMetricCache>>();
  return async (scope: AccessScope, request: AnalysisRequest) => {
    const game = catalog.get(request.season, request.gameVersion);
    try {
      game.metrics.resolve(request.metrics);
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

    const compute = (selection: AnalysisRequest) =>
      analysisBudget(async () => {
        const required = new Set(
          game.metrics
            .resolve(selection.metrics)
            .flatMap(({ metadata }) => metadata.requires),
        );
        if (matches.streamReports)
          return game.analyzeStream(
            matches.streamReports(effective, selection, required),
            selection,
          );
        const reports = await matches.loadReports(
          effective,
          selection,
          required,
        );
        return game.analyze(reports, selection);
      });
    if (!store) return compute(request);
    let cached = caches.get(game);
    if (!cached) {
      cached = createMetricCache(store, game, observe);
      caches.set(game, cached);
    }
    return cached(effective, request, compute);
  };
}
