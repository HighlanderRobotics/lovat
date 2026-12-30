import type { AnalysisRequest } from "@lovat/api";
import type { StoredGameReport } from "@lovat/analysis";
import type { AccessScope } from "../../auth.js";
import type { ReadObservations } from "../reports/index.js";

export interface MatchScouting {
  streamReports?: ReadObservations;
  loadReports(
    scope: AccessScope,
    request: AnalysisRequest,
    requires: ReadonlySet<string>,
  ): Promise<StoredGameReport[]>;
}

export function createMatches(reports: { observations: ReadObservations }) {
  return {
    scouting(
      scope: AccessScope,
      request: AnalysisRequest,
      requires: ReadonlySet<string>,
    ) {
      return reports.observations(scope, request, requires);
    },
  };
}
