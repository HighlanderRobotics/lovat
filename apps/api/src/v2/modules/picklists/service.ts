import type { OperationInput, OperationOutput } from "@lovat/contracts";
import { games, GameError } from "@lovat/analysis";
import type { Analyze } from "../../../services/analysis.js";
import { HttpError } from "../../../errors.js";
import type {
  Authorizer,
  Authorization,
} from "../../platform/authorization.js";
import { canonical, digest } from "../../platform/crypto.js";
import { transaction, type Database } from "../../platform/database.js";
import type { RateLimit } from "../../platform/rate-limit.js";
import { requireAdmin } from "../../platform/policy.js";
import { scorePicklist } from "./scoring.js";
import { fail } from "../../platform/problem.js";
import {
  resolveAnalysisSources,
  type AnalysisSelection,
} from "../../platform/sources.js";
import type { PreferencesService } from "../preferences/service.js";

type Catalog = OperationOutput<"picklists.catalog">;
type Preview = OperationInput<"picklists.preview">;
type CohortInput = AnalysisSelection & { season: string; eventId: string };

export function createPicklistService(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
  analyze: Analyze,
  rateLimit: RateLimit,
) {
  function readScope(state: Authorization, input: CohortInput) {
    return transaction(db, async (tx) => {
      await authorizer.lockCurrent(tx, state);
      const mapping = await tx.appResourceMapping.findUnique({
        where: { id: input.eventId },
      });
      if (mapping?.kind !== "event") fail(404, "resource_not_found");
      const resolved = await resolveAnalysisSources(
        tx,
        state,
        preferences.get(state),
        input,
      );
      const cohort = await tx.tournament.findUnique({
        where: { key: mapping.legacyKey },
        select: {
          seasonYear: true,
          officialDataUpdatedAt: true,
          startDate: true,
          teams: {
            select: { teamNumber: true, team: { select: { name: true } } },
            take: 257,
            orderBy: { teamNumber: "asc" },
          },
        },
      });
      if (!cohort) fail(404, "resource_not_found");
      if (cohort.seasonYear !== resolved.season)
        fail(422, "incompatible_scope");
      if (cohort.teams.length > 256) fail(409, "unsupported_cohort");
      const teams = cohort.teams.map(({ teamNumber }) => teamNumber);
      const revisions = await tx.analysisRevision.findMany({
        where: { teamNumber: { in: [0, ...teams] } },
        orderBy: { teamNumber: "asc" },
      });
      const cohortRevision = digest(
        canonical([input.eventId, resolved.season, teams]),
      );
      const inputRevision = digest(
        canonical([
          cohortRevision,
          resolved.visibilityRevision,
          resolved.events.map(({ id }) => id),
          revisions.map((row) => [row.teamNumber, String(row.revision)]),
        ]),
      );
      const generatedAt = [
        cohort.officialDataUpdatedAt ??
          cohort.startDate ??
          new Date(Date.UTC(resolved.season, 0, 1)),
        ...revisions.map(({ updatedAt }) => updatedAt),
      ]
        .map((value) => value.toISOString())
        .sort()
        .at(-1)!;
      return {
        ...resolved,
        teams,
        roster: cohort.teams.map(({ teamNumber, team }) => ({
          teamNumber,
          name: team.name,
        })),
        cohortRevision,
        inputRevision,
        generatedAt,
      };
    });
  }

  async function catalog(
    state: Authorization,
    input: CohortInput,
    signal: AbortSignal,
  ) {
    const deadline = performance.now() + 1750;
    const read = () => readScope(state, input);
    const scope = await read();
    let game;
    try {
      game = games.get(scope.season);
    } catch (error) {
      if (!(error instanceof GameError)) throw error;
      fail(422, "unsupported_season");
    }
    const definitions = game.metrics
      .metadata()
      .filter((definition) => definition.kind !== "structured");
    if (definitions.length > 200) fail(503, "projection_too_large");
    const numeric = definitions
      .filter((definition) => definition.kind === "number")
      .map(({ id }) => id);
    const available = new Set<string>();
    const batchSize = Math.max(
      1,
      Math.min(64, Math.floor(512 / Math.max(1, numeric.length))),
    );
    try {
      for (
        let start = 0;
        start < scope.teams.length &&
        available.size < numeric.length &&
        scope.sources.length &&
        scope.events.length;
        start += batchSize
      ) {
        if (signal.aborted) fail(499, "request_cancelled");
        if (performance.now() > deadline) fail(504, "deadline_exceeded");
        const batch = await analyze(
          {
            userId: state.identityId,
            teamNumber: state.workspace!.teamNumber,
            role: state.role!,
            sources: {
              teams: {
                mode: "INCLUDE",
                items: scope.sources.map(({ team }) => team),
              },
              tournaments: {
                mode: "INCLUDE",
                items: scope.events.map(({ key }) => key),
              },
            },
          },
          {
            season: scope.season,
            teams: scope.teams.slice(start, start + batchSize),
            metrics: numeric,
            timeline: false,
          },
        );
        for (const { metrics } of Object.values(batch.teams)) {
          for (const [id, result] of Object.entries(metrics)) {
            if (
              result.samples &&
              typeof result.value === "number" &&
              Number.isFinite(result.value)
            )
              available.add(id);
          }
        }
      }
    } catch (error) {
      if (error instanceof HttpError) fail(503, "projection_unavailable");
      throw error;
    }
    if ((await read()).inputRevision !== scope.inputRevision)
      fail(409, "revision_changed");
    const catalogVersion = digest(
      canonical([game.descriptor.id, game.descriptor.version, definitions]),
    );
    const data: Catalog = {
      catalogVersion,
      metrics: definitions.map((metric) => {
        const numeric = metric.kind === "number";
        const eligible = available.has(metric.id);
        return {
          metricId: metric.id,
          label: metric.label
            .replace(/([a-z])([A-Z])/g, "$1 $2")
            .replace(/^./, (letter) => letter.toUpperCase()),
          unit: metric.unit,
          valueType: numeric ? "numeric" : "categorical",
          direction: numeric
            ? metric.rankingDirection === "ascending"
              ? "lower"
              : "higher"
            : "neutral",
          aggregation: "robot-match:v1",
          minimumSampleCount: 1,
          categoricalMappingVersion: null,
          eligible,
          reasonCode: eligible
            ? null
            : numeric
              ? "missing_observations"
              : "no_scoring_mapping",
        };
      }),
      cohort: { teamCount: scope.teams.length, revision: scope.cohortRevision },
      availableInputRevision: scope.inputRevision,
    };
    return {
      data,
      generatedAt: scope.generatedAt,
      dataRevision: digest(canonical(data)),
    };
  }
  async function preview(
    state: Authorization,
    input: Preview,
    signal: AbortSignal,
  ) {
    requireAdmin(state.role);
    await rateLimit.take("picklists-preview:" + state.identityId, 12, 60);
    const definition = "percentile:v1";
    if (input.algorithmVersion && input.algorithmVersion !== definition)
      fail(422, "invalid_algorithm");
    const weights = input.weights
      .slice()
      .sort((a, b) => a.metricId.localeCompare(b.metricId));
    if (
      new Set(weights.map(({ metricId }) => metricId)).size !==
        weights.length ||
      !weights.some(({ weight }) => weight > 0)
    )
      fail(422, "invalid_weights");
    if (Object.keys(input.scope.robotBuildIdsByTeam ?? {}).length)
      fail(422, "invalid_scope");
    const selected = { ...input.scope, season: String(input.scope.season) };
    const deadline = performance.now() + 1600;
    const scope = await readScope(state, selected);
    let game;
    try {
      game = games.get(scope.season);
    } catch (error) {
      if (!(error instanceof GameError)) throw error;
      fail(422, "unsupported_season");
    }
    const definitions = new Map(
      game.metrics.metadata().map((row) => [row.id, row]),
    );
    if (
      weights.some(
        ({ metricId }) => definitions.get(metricId)?.kind !== "number",
      )
    )
      fail(422, "invalid_weights");
    const selectedWeights = weights
      .filter(({ weight }) => weight > 0)
      .map((weight) => ({
        ...weight,
        direction:
          definitions.get(weight.metricId)?.rankingDirection ?? "descending",
      }));
    const metrics = selectedWeights.map((item) => item.metricId);
    const analysis: Awaited<ReturnType<Analyze>>["teams"] = {};
    const batchSize = Math.min(64, Math.floor(512 / metrics.length));
    try {
      for (let i = 0; i < scope.teams.length; i += batchSize) {
        if (signal.aborted) fail(499, "request_cancelled");
        if (performance.now() > deadline) fail(503, "preview_not_ready");
        const batch = await analyze(
          {
            userId: state.identityId,
            teamNumber: state.workspace!.teamNumber,
            role: state.role!,
            sources: {
              teams: {
                mode: "INCLUDE",
                items: scope.sources.map(({ team }) => team),
              },
              tournaments: {
                mode: "INCLUDE",
                items: scope.events.map(({ key }) => key),
              },
            },
          },
          {
            season: scope.season,
            teams: scope.teams.slice(i, i + batchSize),
            metrics,
            timeline: false,
          },
        );
        Object.assign(analysis, batch.teams);
      }
    } catch (error) {
      if (error instanceof HttpError) fail(503, "preview_not_ready");
      throw error;
    }
    const teamIds = await transaction(db, async (tx) => {
      await authorizer.lockCurrent(tx, state);
      // Event roster imports allocate durable IDs ahead of preview. A preview
      // never creates mappings or a persistent picklist.
      const rows = await tx.appResourceMapping.findMany({
        where: { kind: "team", legacyKey: { in: scope.teams.map(String) } },
      });
      return new Map(rows.map((row) => [row.legacyKey, row.id]));
    });
    if (teamIds.size !== scope.teams.length) fail(503, "preview_not_ready");
    if (
      (await readScope(state, selected)).inputRevision !== scope.inputRevision
    )
      fail(503, "preview_not_ready");
    const rows = scorePicklist(
      scope.roster.map((entry) => ({
        ...entry,
        teamId: teamIds.get(String(entry.teamNumber))!,
      })),
      analysis,
      selectedWeights,
    );
    const candidateDefinitionHash = digest(
      canonical([
        definition,
        weights,
        input.scope.eventId,
        scope.season,
        scope.events.map(({ id }) => id),
        scope.sourceWorkspaceIds,
      ]),
    );
    const data: OperationOutput<"picklists.preview"> = {
      previewId: digest(
        canonical([
          candidateDefinitionHash,
          scope.inputRevision,
          scope.visibilityRevision,
        ]),
      ),
      candidateDefinitionHash,
      inputRevision: scope.inputRevision,
      cohortRevision: scope.cohortRevision,
      computedAt: scope.generatedAt,
      status: "ready",
      rows,
    };
    return { data, generatedAt: scope.generatedAt };
  }
  return { catalog, preview };
}
