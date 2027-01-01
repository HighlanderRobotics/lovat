import { registerPicklistMerge } from "./picklistMerge.js";
import { registerAccountLink, type AccountLinkOptions } from "./accountLink.js";
import type { FormPhotoBucket } from "./formPhotos.js";
import { registerCustomForms } from "./customForms.js";
import { registerPostMatch } from "./postMatch.js";
import { registerEventRankings } from "./eventRankings.js";
import { registerAllianceNotes } from "./allianceNotes.js";
import { registerMetricRanks } from "./metricRanks.js";
import { registerOverview } from "./overview.js";
import { createPublicStatisticsReader } from "../official.js";
import { registerGamePredictions } from "./gamePredictions.js";
import { registerGameReports } from "./gameReports.js";
import type { GameCatalog } from "@lovat/analysis";
import { createLegacyOpenApiDocument } from "@lovat/api/legacy";
import { createOfficialReader, type OfficialReader } from "../official.js";
import { ServiceRouter } from "../http/router.js";
import { registerDashboard } from "./dashboard.js";
import { registerAccounts } from "./accounts.js";
import { registerAnalysis, type Analyze } from "./analysis.js";
import { registerApiKeys } from "./apiKeys.js";
import { registerCatalog } from "./catalog.js";
import { registerCollection } from "./collection.js";
import { registerEvents } from "./events.js";
import { registerOnboarding } from "./onboarding.js";
import { registerPicklists } from "./picklists.js";
import { registerPredictions } from "./predictions.js";
import { registerPrivateForecasts } from "./privateForecasts.js";
import { registerReports } from "./reports.js";
import { registerSettings } from "./settings.js";
import { registerShifts } from "./shifts.js";
import { registerScoutingAlliances } from "./scoutingAlliances.js";
import { registerSlack, type SlackOptions } from "./slack.js";
import { registerTraining } from "./training.js";
export interface ServiceOptions {
  baseUrl: string;
  accountLink?: AccountLinkOptions;
  formPhotos?: FormPhotoBucket;
  commit: string;
  analyze: Analyze;
  gameCatalog?: GameCatalog;
  official?: OfficialReader;
  statistics?: (team: number, event: string) => Promise<number | null>;
  website?: string;
  slack?: SlackOptions;
}
export function createServices(options: ServiceOptions) {
  const router = new ServiceRouter();
  const official = options.official ?? createOfficialReader(undefined);
  const website = options.website ?? "https://lovat.app";
  const legacyAnalyze: Analyze = (scope, request) =>
    options.analyze(scope, { ...request, gameVersion: 1 });
  const modules: [string, () => void][] = [
    ["accounts", () => registerAccounts(router, Boolean(options.accountLink))],
    ["accountLink", () => registerAccountLink(router, options.accountLink)],
    [
      "overview",
      () =>
        registerOverview(
          router,
          legacyAnalyze,
          options.statistics ?? createPublicStatisticsReader(),
        ),
    ],
    ["dashboard", () => registerDashboard(router)],
    ["postMatch", () => registerPostMatch(router)],
    ["customForms", () => registerCustomForms(router, options.formPhotos)],
    ["eventRankings", () => registerEventRankings(router)],
    ["allianceNotes", () => registerAllianceNotes(router)],
    ["metricRanks", () => registerMetricRanks(router, legacyAnalyze)],
    ["apiKeys", () => registerApiKeys(router)],
    ["catalog", () => registerCatalog(router)],
    ["collection", () => registerCollection(router)],
    ["picklists", () => registerPicklists(router)],
    ["picklistMerge", () => registerPicklistMerge(router)],
    ["reports", () => registerReports(router)],
    ["gameReports", () => registerGameReports(router, options.gameCatalog)],
    [
      "gamePredictions",
      () =>
        registerGamePredictions(router, options.analyze, options.gameCatalog),
    ],
    ["settings", () => registerSettings(router, website)],
    ["shifts", () => registerShifts(router)],
    ["scoutingAlliances", () => registerScoutingAlliances(router)],
    ["analysis", () => registerAnalysis(router, legacyAnalyze, official)],
    ["predictions", () => registerPredictions(router, legacyAnalyze, official)],
    ["privateForecasts", () => registerPrivateForecasts(router, legacyAnalyze)],
    ["training", () => registerTraining(router)],
    ["events", () => registerEvents(router, legacyAnalyze, official)],
    ["onboarding", () => registerOnboarding(router, website)],
    [
      "slack",
      () =>
        registerSlack(router, options.slack ?? { baseUrl: options.baseUrl }),
    ],
    [
      "index",
      () => {
        router.add("GET", "/status", "public", async () => "Server running");
        router.add("GET", "/version", "public", async () => ({
          version: "26.0.0",
          gitCommit: options.commit,
        }));
        router.add("GET", "/v1/doc.json", "public", async () =>
          createLegacyOpenApiDocument({
            version: "26.0.0",
            baseUrl: options.baseUrl,
          }),
        );
      },
    ],
  ];
  for (const [name, register] of modules) {
    const start = router.endpoints.length;
    register();
    for (const endpoint of router.endpoints.slice(start))
      endpoint.module = "apps/api/src/services/" + name + ".ts";
  }
  return router;
}
