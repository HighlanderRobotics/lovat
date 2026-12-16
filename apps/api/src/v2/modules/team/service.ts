import type { Analyze } from "../../../services/analysis.js";
import type { Authorizer } from "../../platform/authorization.js";
import type { Database } from "../../platform/database.js";
import type { PreferencesService } from "../preferences/service.js";
import { createTeamBreakdownService } from "./breakdowns.js";
import { createTeamFavoriteService } from "./favorites.js";
import { createTeamMatchHistoryService } from "./matches.js";
import { createTeamMetricsService } from "./metrics.js";
import { createTeamNotesService } from "./notes.js";

export function createTeamService(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
  analyze: Analyze,
  revisionKey: string,
) {
  const favorites = createTeamFavoriteService(db, authorizer);
  return {
    breakdowns: createTeamBreakdownService(
      db,
      authorizer,
      preferences,
      revisionKey,
    ),
    favorites,
    matches: createTeamMatchHistoryService(
      db,
      authorizer,
      preferences,
      revisionKey,
    ),
    metrics: createTeamMetricsService(
      db,
      authorizer,
      preferences,
      analyze,
      revisionKey,
      favorites,
    ),
    notes: createTeamNotesService(db, authorizer, preferences, revisionKey),
  };
}
