import type { MetricMetadata } from "@lovat/api";
import type { OperationOutput } from "@lovat/contracts";
import { games, GameError } from "@lovat/analysis";
import type {
  Authorizer,
  Authorization,
} from "../../platform/authorization.js";
import { canonical, digest } from "../../platform/crypto.js";
import { transaction, type Database } from "../../platform/database.js";
import { cursorCodec } from "../../platform/http.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";
import { labelFor } from "../events/schedule.js";
import type { PreferencesService } from "../preferences/service.js";
import { teamScope, type PageQuery, type TeamSelection } from "./scope.js";

type BreakdownList = OperationOutput<"team.breakdowns">;
type Detail = OperationOutput<"team.breakdown.detail">;
type Definition = MetricMetadata & {
  breakdown: NonNullable<MetricMetadata["breakdown"]>;
};

const formatLabel = (value: string) =>
  value
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

function optionIds(input: unknown, definition: Definition) {
  if (input === undefined || input === null) return null;
  const entries = Array.isArray(input) ? input : [input];
  const selected = entries.map((value) =>
    typeof value === "boolean" ? String(value).toUpperCase() : value,
  );
  if (
    selected.some(
      (value) =>
        typeof value !== "string" ||
        !definition.breakdown.options.includes(value),
    )
  )
    return null;
  const values = definition.breakdown.options.filter((option) =>
    selected.includes(option),
  );
  return definition.breakdown.selectionKind === "single" && values.length !== 1
    ? null
    : values;
}

function summarize(
  definition: Definition,
  reports: { slotKey: string; selection: string[] | null }[],
): BreakdownList["items"][number] {
  const policy = definition.breakdown;
  const counts = new Map(policy.options.map((option) => [option, 0]));
  let answeredCount = 0;
  let missingCount = 0;
  if (policy.denominatorKind === "report") {
    for (const report of reports) {
      if (!report.selection) {
        missingCount++;
        continue;
      }
      answeredCount++;
      for (const option of report.selection)
        counts.set(option, counts.get(option)! + 1);
    }
  } else {
    const matches = new Map<string, Map<string, number>>();
    for (const report of reports) {
      const votes = matches.get(report.slotKey) ?? new Map<string, number>();
      matches.set(report.slotKey, votes);
      for (const option of report.selection ?? [])
        votes.set(option, (votes.get(option) ?? 0) + 1);
    }
    for (const votes of matches.values()) {
      const total = Array.from(votes.values()).reduce(
        (sum, count) => sum + count,
        0,
      );
      const winner = Array.from(votes).find(([, count]) => count > total / 2);
      if (!winner) {
        missingCount++;
        continue;
      }
      answeredCount++;
      counts.set(winner[0], counts.get(winner[0])! + 1);
    }
  }
  return {
    metricId: definition.id,
    definitionVersion: String(definition.version),
    label: formatLabel(definition.label),
    selectionKind: policy.selectionKind,
    denominatorKind: policy.denominatorKind,
    answeredCount,
    missingCount,
    options: policy.options.map((optionId) => ({
      optionId,
      label: formatLabel(optionId),
      count: counts.get(optionId)!,
      share: answeredCount ? counts.get(optionId)! / answeredCount : null,
    })),
  };
}

export function createTeamBreakdownService(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
  revisionKey: string,
) {
  const cursor = cursorCodec(revisionKey);

  async function project(
    state: Authorization,
    selection: TeamSelection & PageQuery & { optionIds?: string[] },
    metricId?: string,
  ) {
    const limitText = selection.limit ?? "50";
    const limit = Number(limitText);
    if (!/^\d{1,3}$/.test(limitText) || limit < 1 || limit > 100)
      fail(400, "invalid_query");
    return transaction(db, async (tx) => {
      await authorizer.lockCurrent(tx, state);
      const { team, scope, events, sources } = await teamScope(
        tx,
        state,
        selection,
        preferences,
      );
      let game;
      try {
        game = games.get(scope.season);
      } catch (error) {
        if (!(error instanceof GameError)) throw error;
        fail(422, "unsupported_season");
      }
      const registry = game.metrics.metadata();
      const selected = metricId
        ? registry.find(({ id }) => id === metricId)
        : undefined;
      if (metricId && !selected) fail(404, "metric_not_found");
      if (selected && !selected.breakdown) fail(422, "renderer_mismatch");
      const definitions = (selected ? [selected] : registry).filter(
        (metric): metric is Definition => metric.breakdown !== undefined,
      );
      const requested = selection.optionIds ?? [];
      if (
        selected &&
        requested.some(
          (option) => !selected.breakdown!.options.includes(option),
        )
      )
        fail(422, "invalid_option");
      if (definitions.length > 200) fail(503, "projection_too_large");

      // FRC 2026 App analysis reads the legacy competition capture store.
      // Read only the registered categorical fields, without event timelines.
      const reports = await tx.scoutReport.findMany({
        where: {
          training: false,
          reliability: { in: ["VERIFIED", "UNVERIFIED"] },
          scouter: {
            sourceTeamNumber: { in: sources.map(({ team }) => team) },
          },
          teamMatchData: {
            teamNumber: team.teamNumber,
            tournamentKey: { in: events.map(({ key }) => key) },
            matchType: { not: "PRACTICE" },
          },
        },
        take: 5001,
        select: {
          uuid: true,
          teamMatchKey: true,
          startTime: true,
          submittedAt: true,
          scouter: { select: { sourceTeamNumber: true, name: true } },
          inProgress: { select: { submittedAt: true } },
          teamMatchData: {
            select: {
              tournamentKey: true,
              matchKey: true,
              matchNumber: true,
              matchType: true,
              match: { select: { displayOrder: true, setNumber: true } },
            },
          },
          robotRoles: true,
          feederTypes: true,
          fieldTraversal: true,
          endgameClimb: true,
          beached: true,
          scoresWhileMoving: true,
          disrupts: true,
          autoClimb: true,
          intakeType: true,
        },
      });
      if (reports.length > 5000) fail(503, "projection_too_large");
      const readOptions = (
        report: (typeof reports)[number],
        definition: Definition,
      ) =>
        optionIds(
          (report as Record<string, unknown>)[definition.requires[0]],
          definition,
        );
      const summaries = definitions.map((definition) =>
        summarize(
          definition,
          reports.map((report) => ({
            slotKey: report.teamMatchKey,
            selection: readOptions(report, definition),
          })),
        ),
      );
      const generatedAt = reports.reduce(
        (latest, report) => {
          const submitted = (
            report.submittedAt ??
            report.inProgress?.submittedAt ??
            report.startTime
          ).toISOString();
          return submitted > latest ? submitted : latest;
        },
        new Date(Date.UTC(scope.season, 0, 1)).toISOString(),
      );
      if (!selected) {
        const data: BreakdownList = {
          team,
          scope,
          items: summaries,
          nextCursor: null,
        };
        return { data, generatedAt, dataRevision: digest(canonical(data)) };
      }

      const definition = definitions[0];
      const summary = summaries[0];
      const byEvent = new Map(
        events.map((event, order) => [event.key, { ...event, order }]),
      );
      const bySource = new Map(sources.map((source) => [source.team, source]));
      const rows = reports
        .flatMap((report) => {
          const options = readOptions(report, definition);
          if (
            !options ||
            (requested.length && !options.some((id) => requested.includes(id)))
          )
            return [];
          const slot = report.teamMatchData;
          const event = byEvent.get(slot.tournamentKey)!;
          const source = bySource.get(report.scouter.sourceTeamNumber)!;
          const level =
            slot.matchType === "QUALIFICATION" ? "qualification" : "playoff";
          const matchKey =
            slot.matchKey ??
            event.key +
              "_" +
              (level === "qualification" ? "qm" : "em") +
              slot.matchNumber;
          const observedAt = report.startTime.toISOString();
          const ownName =
            source.id === state.workspace!.id ? report.scouter.name : null;
          return [
            {
              reportKey: JSON.stringify(["legacy", report.uuid]),
              matchKey,
              event,
              matchOrder: slot.match?.displayOrder ?? slot.matchNumber,
              matchLabel: labelFor(
                level,
                slot.matchNumber,
                slot.match?.setNumber ?? null,
              ),
              selectedOptionIds: options,
              attribution: {
                sourceWorkspace: {
                  workspaceId: source.id,
                  displayName: source.name,
                  teamNumber: source.team,
                },
                scouter: {
                  displayName: ownName ?? "Scouter",
                  attributionKind: ownName
                    ? ("named" as const)
                    : ("unknown" as const),
                },
                observedAt,
                submittedAt:
                  report.submittedAt?.toISOString() ??
                  report.inProgress?.submittedAt?.toISOString() ??
                  observedAt,
              },
            },
          ];
        })
        .sort(
          (a, b) =>
            a.event.order - b.event.order ||
            a.matchOrder - b.matchOrder ||
            a.matchKey.localeCompare(b.matchKey) ||
            a.reportKey.localeCompare(b.reportKey),
        );
      const cursorScope = digest(
        canonical([
          state.identityId,
          team.teamId,
          scope,
          metricId,
          requested.slice().sort(),
          limit,
        ]),
      );
      const dataRevision = digest(canonical([team, scope, summary, rows]));
      let start = 0;
      if (selection.cursor) {
        const saved = cursor.decode<{
          scope: string;
          revision: string;
          last: string;
        }>(selection.cursor);
        if (saved.scope !== cursorScope) fail(400, "invalid_cursor");
        if (saved.revision !== dataRevision) fail(409, "cursor_expired");
        const index = rows.findIndex(
          ({ reportKey }) => reportKey === saved.last,
        );
        if (index < 0) fail(409, "cursor_expired");
        start = index + 1;
      }
      const page = rows.slice(start, start + limit);
      const [matchIds, reportIds] = await Promise.all([
        resourceIds(
          tx,
          "match",
          page.map(({ matchKey }) => matchKey),
        ),
        resourceIds(
          tx,
          "report",
          page.map(({ reportKey }) => reportKey),
        ),
      ]);
      const items: Detail["items"] = page.map((row) => {
        const reportId = reportIds.get(row.reportKey)!;
        return {
          observationId: digest(canonical([metricId, reportId])),
          eventId: row.event.id,
          eventLabel: row.event.name,
          matchId: matchIds.get(row.matchKey)!,
          matchLabel: row.matchLabel,
          selectedOptionIds: row.selectedOptionIds,
          reportId,
          attribution: row.attribution,
        };
      });
      const last = page.at(-1);
      const data: Detail = {
        team,
        scope,
        summary,
        items,
        nextCursor:
          last && start + page.length < rows.length
            ? cursor.encode({
                scope: cursorScope,
                revision: dataRevision,
                last: last.reportKey,
              })
            : null,
      };
      return { data, generatedAt, dataRevision };
    });
  }
  return {
    list: (state: Authorization, selection: TeamSelection) =>
      project(state, selection),
    detail: (
      state: Authorization,
      selection: TeamSelection & PageQuery & { optionIds?: string[] },
      metricId: string,
    ) => project(state, selection, metricId),
  };
}
