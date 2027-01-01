import { offseasonAnalysisFilter } from "@lovat/db";
import type { Analyze } from "../../../services/analysis.js";
import { rankTeams } from "../../../services/analysis/ranking.js";
import type { AccessScope } from "../../../auth.js";
import { HttpError } from "../../../errors.js";
import type { OperationOutput } from "@lovat/contracts";
import { games, GameError } from "@lovat/analysis";
import type {
  Authorizer,
  Authorization,
} from "../../platform/authorization.js";
import { canonical, digest } from "../../platform/crypto.js";
import {
  transaction,
  type Database,
  type Transaction,
} from "../../platform/database.js";
import { fail } from "../../platform/problem.js";
import type { PreferencesService } from "../preferences/service.js";
import { projectTeamOverview, overviewScoreMetrics } from "./overview.js";
import type { createTeamFavoriteService } from "./favorites.js";
import { cursorCodec } from "../../platform/http.js";
import { metricObservations } from "./metric-observations.js";
import { teamScope, type PageQuery, type TeamSelection } from "./scope.js";

type Metrics = OperationOutput<"team.metrics">;
type Group = Metrics["groups"][number];
type Entry = Group["items"][number];

const categories2026 = [
  {
    id: "score",
    label: "Scoring",
    metrics: ["totalPoints", "autoPoints", "teleopPoints", "rawLovatScore"],
  },
  {
    id: "hub",
    label: "Hub",
    metrics: ["fuelPerSecond", "accuracy", "volleysPerMatch"],
  },
  {
    id: "feeding",
    label: "Feeding",
    metrics: ["timeFeeding", "feedingRate", "feedsPerMatch", "totalBallsFed"],
  },
  {
    id: "defense",
    label: "Driving and Defense",
    metrics: [
      "driverAbility",
      "contactDefenseTime",
      "defenseEffectiveness",
      "campingDefenseTime",
      "totalDefenseTime",
    ],
  },
  {
    id: "climb",
    label: "Climb",
    metrics: [
      "l1StartTime",
      "l2StartTime",
      "l3StartTime",
      "autoClimbStartTime",
    ],
  },
  {
    id: "throughput",
    label: "Throughput",
    metrics: ["totalFuelOutputted", "totalBallThroughput", "outpostIntakes"],
  },
] as const;
const categoriesBySeason = new Map([[2026, categories2026]]);
const humanize = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

export function createTeamMetricsService(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
  analyze: Analyze,
  revisionKey: string,
  favorites: ReturnType<typeof createTeamFavoriteService>,
) {
  const cursor = cursorCodec(revisionKey);
  async function project(
    state: Authorization,
    selection: TeamSelection & PageQuery,
    signal: AbortSignal,
    metricId?: string,
    overview = false,
  ) {
    const deadline = performance.now() + 1750;
    const rawLimit = selection.limit ?? "50";
    const limit = Number(rawLimit);
    if (metricId && (!/^\d{1,3}$/.test(rawLimit) || limit < 1 || limit > 100))
      fail(400, "invalid_query");
    const read = async (tx: Transaction) => {
      await authorizer.lockCurrent(tx, state);
      const resolved = await teamScope(tx, state, selection, preferences);
      const { team, scope, events, sources } = resolved;
      let game;
      try {
        game = games.get(scope.season);
      } catch (error) {
        if (!(error instanceof GameError)) throw error;
        fail(422, "unsupported_season");
      }
      const base = {
        training: false,
        scouter: {
          sourceTeamNumber: { in: sources.map((row) => row.team) },
        },
      };
      const eligible = {
        ...base,
        reliability: {
          in: ["VERIFIED", "UNVERIFIED"] as ("VERIFIED" | "UNVERIFIED")[],
        },
      };
      const competition = {
        tournamentKey: { in: events.map((event) => event.key) },
        matchType: { not: "PRACTICE" as const },
        ...offseasonAnalysisFilter(events.length === 1),
      };
      // Match the storage provider selected by the shared game analysis service.
      const legacy =
        game.descriptor.id === "frc-2026" && game.descriptor.version === 1;
      const provider = {
        seasonYear: scope.season,
        gameId: game.descriptor.id,
        gameVersion: game.descriptor.version,
      };
      const includedGame = { ...eligible, ...provider };
      const [cohort, slots, total] =
        sources.length && events.length
          ? await Promise.all([
              tx.teamMatchData.groupBy({
                by: ["teamNumber"],
                orderBy: { teamNumber: "asc" },
                take: 1001,
                where: {
                  ...competition,
                  ...(legacy
                    ? { scoutReports: { some: eligible } }
                    : { gameReports: { some: includedGame } }),
                },
              }),
              legacy
                ? tx.scoutReport.groupBy({
                    by: ["teamMatchKey"],
                    orderBy: { teamMatchKey: "asc" },
                    take: 5001,
                    where: {
                      ...eligible,
                      teamMatchData: {
                        ...competition,
                        teamNumber: team.teamNumber,
                      },
                    },
                    _count: { _all: true },
                  })
                : tx.gameReport.groupBy({
                    by: ["teamMatchKey"],
                    orderBy: { teamMatchKey: "asc" },
                    take: 5001,
                    where: {
                      ...includedGame,
                      teamMatchData: {
                        ...competition,
                        teamNumber: team.teamNumber,
                      },
                    },
                    _count: { _all: true },
                  }),
              legacy
                ? tx.scoutReport.count({
                    where: {
                      ...base,
                      teamMatchData: {
                        ...competition,
                        teamNumber: team.teamNumber,
                      },
                    },
                  })
                : tx.gameReport.count({
                    where: {
                      ...base,
                      ...provider,
                      teamMatchData: {
                        ...competition,
                        teamNumber: team.teamNumber,
                      },
                    },
                  }),
            ])
          : ([[], [], 0] as const);
      if (cohort.length > 1000 || slots.length > 5000)
        fail(503, "projection_too_large");
      const reportCount = slots.reduce((n, row) => n + row._count._all, 0);
      const population = [
        ...new Set([...cohort.map((row) => row.teamNumber), team.teamNumber]),
      ];
      const revisions = await tx.analysisRevision.findMany({
        where: { teamNumber: { in: [0, ...population] } },
        orderBy: { teamNumber: "asc" },
        select: { teamNumber: true, revision: true, updatedAt: true },
      });
      const inputRevision = digest(
        canonical([
          scope,
          population,
          reportCount,
          total,
          slots.length,
          revisions.map(({ teamNumber, revision }) => [
            teamNumber,
            String(revision),
          ]),
        ]),
      );
      const updatedAt =
        revisions
          .map((row) => row.updatedAt.toISOString())
          .sort()
          .at(-1) ?? null;
      return {
        ...resolved,
        game,
        reportCount,
        total,
        matchCount: slots.length,
        population,
        inputRevision,
        updatedAt,
        revisions,
      };
    };

    const input = await transaction(db, read);
    const { game, team, scope, events, sources, population } = input;
    const selected: AccessScope = {
      userId: state.identityId,
      teamNumber: state.workspace!.teamNumber,
      role: state.role!,
      sources: {
        teams: { mode: "INCLUDE", items: sources.map((row) => row.team) },
        tournaments: { mode: "INCLUDE", items: events.map((row) => row.key) },
      },
    };
    const catalog = game.metrics.metadata();
    const definition = metricId
      ? catalog.find(({ id }) => id === metricId)
      : undefined;
    if (metricId && !definition) fail(404, "metric_not_found");
    if (definition && definition.kind !== "number")
      fail(422, "renderer_mismatch");
    const definitions = definition
      ? [definition]
      : catalog.filter(
          (entry) =>
            entry.kind === "number" &&
            (!overview || entry.id === "rawLovatScore"),
        );
    if (definitions.length > 200) fail(503, "projection_too_large");
    const analysis = { season: scope.season, teams: {} } as Awaited<
      ReturnType<Analyze>
    >;
    const request = {
      season: scope.season,
      metrics: definitions.map(({ id }) => id),
      timeline: false,
    };
    // Identical team inputs stay reusable across cohorts. Bound sequential batches
    // so one season read cannot monopolize the cold-analysis budget.
    const batchSize = Math.max(
      1,
      Math.min(64, Math.floor(512 / Math.max(1, definitions.length))),
    );
    let timeline: NonNullable<
      Awaited<ReturnType<Analyze>>["teams"][string]["timeline"]
    > = [];
    try {
      for (
        let offset = 0;
        definitions.length && offset < population.length;
        offset += batchSize
      ) {
        if (signal.aborted) fail(499, "request_cancelled");
        if (performance.now() > deadline) fail(504, "deadline_exceeded");
        const batch = await analyze(selected, {
          ...request,
          teams: population.slice(offset, offset + batchSize),
        });
        Object.assign(analysis.teams, batch.teams);
      }
      const seriesMetrics = overview
        ? overviewScoreMetrics.filter((id) =>
            catalog.some((entry) => entry.id === id),
          )
        : request.metrics;
      if ((metricId || overview) && seriesMetrics.length) {
        const history = await analyze(selected, {
          ...request,
          metrics: seriesMetrics,
          teams: [team.teamNumber],
          timeline: true,
        });
        timeline = history.teams[String(team.teamNumber)].timeline ?? [];
      }
    } catch (error) {
      if (error instanceof HttpError) fail(503, "projection_unavailable");
      throw error;
    }
    const categories: readonly {
      id: string;
      label: string;
      metrics: readonly string[];
    }[] = categoriesBySeason.get(scope.season) ?? [];
    const rankRoster = population.map((teamNumber) => ({
      teamNumber,
      name: "",
    }));
    const groups = new Map<string, Group>();
    for (const metric of definitions) {
      const category = categories.find(({ metrics }) =>
        metrics.includes(metric.id),
      );
      const categoryId = category?.id ?? "general";
      const label = humanize(metric.label);
      const definitionVersion = String(metric.version);
      const observation =
        analysis.teams[String(team.teamNumber)]?.metrics[metric.id];
      const value =
        typeof observation?.value === "number" &&
        Number.isFinite(observation.value)
          ? observation.value
          : null;
      const direction = metric.rankingDirection ?? "descending";
      const ordered =
        value === null
          ? []
          : rankTeams(rankRoster, analysis, metric.id, direction);
      const ranked = ordered.find(
        ({ team: number }) => number === team.teamNumber,
      );
      const matchCount = observation?.samples ?? 0;
      const item: Entry = {
        descriptor: {
          metricId: metric.id,
          definitionVersion,
          label,
          shortLabel: label,
          categoryId,
          unit: metric.unit,
          precision: Math.min(metric.precision, 6),
          direction: direction === "ascending" ? "lower" : "higher",
          renderer: "numeric",
          relatedMetricIds: metric.dependencies,
          definitionText: label,
        },
        result: {
          value,
          availability: value === null ? "missing" : "available",
          reasonCode: value === null ? "missing_observation" : null,
          samples: {
            reportCount: input.reportCount,
            matchCount,
            missingMatchCount: input.matchCount - matchCount,
            excludedReportCount: input.total - input.reportCount,
          },
          rank: ranked
            ? {
                position: ranked.rank,
                population: ordered.length,
                scopeLabel:
                  events.length === 1 ? events[0].name : String(scope.season),
                method: "competition:v1",
              }
            : null,
          provenance: {
            origin: "lovat",
            definitionVersion,
            inputRevision: input.inputRevision,
            updatedAt: input.updatedAt,
          },
        },
      };
      const group = groups.get(categoryId) ?? {
        categoryId,
        label: category?.label ?? "General",
        order: category ? categories.indexOf(category) : categories.length,
        items: [],
      };
      group.items.push(item);
      groups.set(categoryId, group);
    }
    const data: Metrics = {
      team,
      scope,
      sourceSummary: {
        reportCount: input.reportCount,
        matchCount: input.matchCount,
      },
      groups: [...groups.values()].sort((a, b) => a.order - b.order),
    };
    const generatedAt =
      input.updatedAt ?? new Date(Date.UTC(scope.season, 0, 1)).toISOString();
    // The analysis service has separate connections. Verify the full source
    // policy and durable data versions again before delivering the result.
    return transaction(db, async (tx) => {
      if ((await read(tx)).inputRevision !== input.inputRevision)
        fail(409, "revision_changed");
      if (overview) {
        const view = await projectTeamOverview(tx, {
          team,
          scope,
          events,
          timeline,
          inputRevision: input.inputRevision,
          rawMetric: data.groups.flatMap((group) => group.items)[0],
          favorite: await favorites.canonical(tx, state, team.teamId),
        });
        return {
          data: view,
          generatedAt,
          dataRevision: digest(canonical(view)),
        };
      }
      if (!metricId)
        return { data, generatedAt, dataRevision: digest(canonical(data)) };
      const [entry] = data.groups.flatMap((group) => group.items);
      const values = Object.values(analysis.teams).flatMap(({ metrics }) => {
        const metric = metrics[metricId];
        return metric?.samples &&
          typeof metric.value === "number" &&
          Number.isFinite(metric.value)
          ? [metric.value]
          : [];
      });
      const comparisonValue = values.length
        ? values.reduce((sum, value) => sum + value, 0) / values.length
        : null;
      const detail = await metricObservations(tx, {
        viewerId: state.identityId,
        pageCursor: selection.cursor,
        cursor,
        limit,
        timeline,
        team,
        scope,
        metricId,
        inputRevision: input.inputRevision,
        eventKeys: events.map(({ key }) => key),
        sourceTeams: sources.map(({ team }) => team),
        gameId: game.descriptor.id,
        gameVersion: game.descriptor.version,
      });
      const observedRevisions = await tx.analysisRevision.findMany({
        where: { teamNumber: { in: [0, ...population] } },
        orderBy: { teamNumber: "asc" },
        select: { teamNumber: true, revision: true, updatedAt: true },
      });
      if (
        observedRevisions.length !== input.revisions.length ||
        observedRevisions.some(
          (row, index) =>
            row.teamNumber !== input.revisions[index].teamNumber ||
            row.revision !== input.revisions[index].revision,
        )
      )
        fail(409, "revision_changed");
      const projection: OperationOutput<"team.metric.detail"> = {
        team,
        scope,
        descriptor: entry.descriptor,
        summary: entry.result,
        comparison: {
          value: comparisonValue,
          availability: comparisonValue === null ? "missing" : "available",
          eligibleTeamCount: values.length,
          definitionText:
            "Arithmetic mean of eligible team aggregates in the selected event and source scope.",
          difference:
            comparisonValue === null || entry.result.value === null
              ? null
              : entry.result.value - comparisonValue,
        },
        ...detail,
      };
      return {
        data: projection,
        generatedAt,
        dataRevision: digest(canonical(projection)),
      };
    });
  }

  return {
    overview: (
      state: Authorization,
      selection: TeamSelection,
      signal: AbortSignal,
    ) => project(state, selection, signal, undefined, true),
    grid: (
      state: Authorization,
      selection: TeamSelection,
      signal: AbortSignal,
    ) => project(state, selection, signal),
    detail: (
      state: Authorization,
      selection: TeamSelection & PageQuery,
      signal: AbortSignal,
      metricId: string,
    ) => project(state, selection, signal, metricId),
  };
}
