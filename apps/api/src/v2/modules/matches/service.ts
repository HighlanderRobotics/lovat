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
import { allows, resolveAnalysisSources } from "../../platform/sources.js";
import { createEventScheduleService } from "../events/schedule.js";
import type { PreferencesService } from "../preferences/service.js";
import { projectReport, reliability } from "../reports/detail.js";
import {
  noteRevision,
  reportCaptureRevision,
  visibleReport,
} from "../reports/source.js";

type ReportList = OperationOutput<"matches.reports">;
type Query = {
  matchId: string;
  participantId?: string;
  alliance?: string;
  hasNotes?: string;
  metricId?: string;
  limit?: string;
  cursor?: string;
  sourceWorkspaceIds?: string[];
};

export function createMatchService(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
  revisionKey: string,
) {
  const cursors = cursorCodec(revisionKey);
  async function reports(state: Authorization, query: Query) {
    const rawLimit = query.limit ?? "50";
    const limit = Number(rawLimit);
    if (
      !/^\d{1,3}$/.test(rawLimit) ||
      limit < 1 ||
      limit > 100 ||
      (query.alliance !== undefined &&
        query.alliance !== "red" &&
        query.alliance !== "blue") ||
      (query.hasNotes !== undefined &&
        query.hasNotes !== "true" &&
        query.hasNotes !== "false")
    )
      fail(400, "invalid_query");
    return transaction(db, async (tx) => {
      await authorizer.lockCurrent(tx, state);
      const saved = preferences.get(state);
      const mapping = await tx.appResourceMapping.findUnique({
        where: { id: query.matchId },
      });
      if (mapping?.kind !== "match") fail(404, "resource_not_found");
      const official = await tx.match.findUnique({
        where: { key: mapping.legacyKey },
        select: { tournamentKey: true, competitionLevel: true },
      });
      const practice = !official
        ? /^(.*)_pm([1-9]\d{0,4})$/.exec(mapping.legacyKey)
        : null;
      if (!official && !practice) fail(404, "resource_not_found");
      if (practice && Number(practice[2]) > 32767)
        fail(404, "resource_not_found");
      const eventKey = official?.tournamentKey ?? practice![1];
      const event = await tx.tournament.findUnique({
        where: { key: eventKey },
        select: { seasonYear: true },
      });
      if (!event?.seasonYear) fail(404, "resource_not_found");
      const eventId = (await resourceIds(tx, "event", [eventKey])).get(
        eventKey,
      )!;
      const resolved = await resolveAnalysisSources(tx, state, saved, {
        season: String(event.seasonYear),
        eventIds: [eventId],
        sourceWorkspaceIds: query.sourceWorkspaceIds,
      });
      const sources = allows(saved.tournamentSourceRule, eventKey)
        ? resolved.sources
        : [];
      const level = practice
        ? "practice"
        : official?.competitionLevel === "QUALIFICATION"
          ? "qualification"
          : "playoff";
      const schedule = await createEventScheduleService(
        db,
        authorizer,
        preferences,
        revisionKey,
        [mapping.legacyKey],
        undefined,
        { tx, sourceWorkspaceIds: sources.map(({ id }) => id) },
      )(state, { eventId, level });
      const entry = schedule.data.items.find(
        (item) => item.kind === "match" && item.match.matchId === query.matchId,
      );
      if (!entry || entry.kind !== "match") fail(404, "resource_not_found");
      const participants = new Map<
        number,
        { id: string; alliance: string; order: number }
      >();
      for (const [alliance, side] of Object.entries(entry.match.alliances)) {
        for (const slot of side.stations) {
          if (slot.participant)
            participants.set(slot.participant.team.teamNumber, {
              id: slot.participant.participantId,
              alliance,
              order: (alliance === "red" ? 0 : 3) + slot.station,
            });
        }
      }
      const focus = [...participants.values()].find(
        (target) => target.id === query.participantId,
      );
      if (query.participantId && !focus) fail(422, "participant_not_in_match");
      if (focus && query.alliance && focus.alliance !== query.alliance)
        fail(422, "incompatible_filter");
      let metric;
      try {
        const metadata = games.get(event.seasonYear).metrics.metadata();
        metric = metadata.find(
          (value) =>
            value.id === (query.metricId ?? "rawLovatScore") &&
            value.kind === "number",
        );
      } catch (error) {
        if (!(error instanceof GameError)) throw error;
      }
      if (query.metricId && !metric) fail(422, "metric_not_applicable");

      const where = {
        training: false,
        scouter: { sourceTeamNumber: { in: sources.map(({ team }) => team) } },
        teamMatchData: {
          teamNumber: {
            in: [...participants]
              .filter(
                ([, target]) =>
                  (!focus || focus.id === target.id) &&
                  (!query.alliance || query.alliance === target.alliance),
              )
              .map(([team]) => team),
          },
          ...(practice
            ? {
                tournamentKey: eventKey,
                matchType: "PRACTICE" as const,
                practiceScheduled: true,
                matchNumber: Number(practice[2]),
              }
            : { matchKey: mapping.legacyKey }),
        },
      };
      const capture = {
        uuid: true,
        startTime: true,
        reliability: true,
        scouter: { select: { sourceTeamNumber: true, name: true } },
        teamMatchData: { select: { teamNumber: true } },
      } as const;
      const [legacy, game] = await Promise.all([
        tx.scoutReport.findMany({
          where,
          take: 1001,
          select: {
            ...capture,
            notes: true,
            submittedAt: true,
            inProgress: { select: { submittedAt: true, schemaVersion: true } },
          },
        }),
        tx.gameReport.findMany({
          where,
          take: 1001,
          select: {
            ...capture,
            createdAt: true,
            reportVersion: true,
          },
        }),
      ]);
      if (legacy.length + game.length > 1000) fail(503, "projection_too_large");
      const identity = await tx.appIdentity.findUnique({
        where: { id: state.identityId },
        select: { legacyUserId: true },
      });
      const legacyFlags = identity?.legacyUserId
        ? await tx.scoutReport.findMany({
            where: {
              uuid: { in: legacy.map(({ uuid }) => uuid) },
              flaggedBy: { some: { id: identity.legacyUserId } },
            },
            select: { uuid: true },
          })
        : [];
      const flagged = new Set(legacyFlags.map(({ uuid }) => uuid));
      const gameNotes = game.length
        ? await tx.$queryRaw<
            { uuid: string; note: string | null; size: number }[]
          >`
        SELECT uuid,
          CASE WHEN octet_length(data->>'notes') <= 60000 THEN data->>'notes' END AS note,
          COALESCE(octet_length(data->>'notes'), 0) AS size
        FROM "GameReport"
        WHERE uuid = ANY(${game.map(({ uuid }) => uuid)}::text[])
          AND jsonb_typeof(data->'notes') = 'string'
      `
        : [];
      if (gameNotes.some(({ size }) => size > 60000))
        fail(503, "projection_too_large");
      const noteById = new Map(gameNotes.map(({ uuid, note }) => [uuid, note]));
      const selected = [
        ...legacy.map((row) => ({
          ...row,
          kind: "legacy" as const,
          original: row.notes,
          submittedAt:
            row.submittedAt ?? row.inProgress?.submittedAt ?? row.startTime,
          captureVersion: String(row.inProgress?.schemaVersion ?? 1),
        })),
        ...game.map((row) => ({
          ...row,
          kind: "game" as const,
          original: noteById.get(row.uuid) ?? "",
          submittedAt: row.createdAt,
          captureVersion: String(row.reportVersion),
        })),
      ].map((row) => ({ ...row, key: JSON.stringify([row.kind, row.uuid]) }));
      const reportIds = await resourceIds(
        tx,
        "report",
        selected.map(({ key }) => key),
      );
      const annotations = await tx.appResourceMapping.findMany({
        where: { id: { in: [...reportIds.values()] } },
        select: {
          id: true,
          reportCorrections: {
            take: 1,
            orderBy: { revision: "desc" },
            select: { text: true, createdAt: true, revision: true },
          },
          reportFlags: {
            where: { identityId: state.identityId },
            select: { isFlagged: true, revision: true },
          },
        },
      });
      const byReport = new Map(annotations.map((row) => [row.id, row]));
      const bySource = new Map(sources.map((source) => [source.team, source]));
      const rows = selected
        .flatMap((row) => {
          const reportId = reportIds.get(row.key)!;
          const annotation = byReport.get(reportId);
          const correction = annotation?.reportCorrections[0];
          const text = (correction?.text ?? row.original).replaceAll(
            "\r\n",
            "\n",
          );
          const hasNotes = text.trim().length > 0;
          if (
            query.hasNotes !== undefined &&
            hasNotes !== (query.hasNotes === "true")
          )
            return [];
          const participant = participants.get(row.teamMatchData.teamNumber)!;
          const source = bySource.get(row.scouter.sourceTeamNumber)!;
          const name =
            source.id === state.workspace!.id ? row.scouter.name : null;
          return [
            {
              order: participant.order,
              reportId,
              participantId: participant.id,
              matchId: query.matchId,
              captureRevision: reportCaptureRevision(row),
              reportSchemaVersion: row.captureVersion,
              attribution: {
                sourceWorkspace: {
                  workspaceId: source.id,
                  displayName: source.name,
                  teamNumber: source.team,
                },
                scouter: {
                  displayName: name ?? "Scouter",
                  attributionKind: name
                    ? ("named" as const)
                    : ("unknown" as const),
                },
                observedAt: row.startTime.toISOString(),
                submittedAt: row.submittedAt.toISOString(),
              },
              reliability: reliability[row.reliability] ?? "unknown",
              note: hasNotes
                ? {
                    text,
                    revision: correction
                      ? String(correction.revision)
                      : noteRevision(row.original, row.submittedAt),
                    correctedAt: correction?.createdAt.toISOString() ?? null,
                  }
                : null,
              isFlaggedByMe:
                annotation?.reportFlags[0]?.isFlagged ??
                (row.kind === "legacy" && flagged.has(row.uuid)),
            },
          ];
        })
        .sort(
          (a, b) =>
            a.order - b.order ||
            a.attribution.submittedAt.localeCompare(
              b.attribution.submittedAt,
            ) ||
            a.reportId.localeCompare(b.reportId),
        );
      const revisions = await tx.analysisRevision.findMany({
        where: { teamNumber: { in: [0, ...participants.keys()] } },
        select: { teamNumber: true, revision: true, updatedAt: true },
        orderBy: { teamNumber: "asc" },
      });
      const cursorScope = digest(
        canonical([
          state.identityId,
          resolved.visibilityRevision,
          query.matchId,
          query.participantId ?? null,
          query.alliance ?? null,
          query.hasNotes ?? null,
          metric?.id ?? null,
          limit,
        ]),
      );
      const dataRevision = digest(
        canonical([
          entry.match.revision,
          rows,
          revisions.map(({ teamNumber, revision }) => [
            teamNumber,
            String(revision),
          ]),
        ]),
      );
      let start = 0;
      if (query.cursor) {
        const saved = cursors.decode<{
          scope: string;
          revision: string;
          last: string;
        }>(query.cursor);
        if (saved.scope !== cursorScope) fail(400, "invalid_cursor");
        if (saved.revision !== dataRevision) fail(409, "cursor_expired");
        const index = rows.findIndex(({ reportId }) => reportId === saved.last);
        if (index < 0) fail(409, "cursor_expired");
        start = index + 1;
      }
      const items: ReportList["items"] = [];
      let bytes = 0;
      for (const { order: _order, ...row } of rows.slice(
        start,
        start + limit,
      )) {
        let individual: ReportList["items"][number]["metric"] = null;
        if (metric) {
          const visible = await visibleReport(tx, state, row.reportId);
          const detail = await projectReport(
            tx,
            visible,
            row.reportId,
            async () => schedule.data,
            metric.id,
          );
          const value = detail.groups
            .flatMap((group) => group.items)
            .find((item) => item.descriptor.metricId === metric.id);
          individual = {
            metricId: metric.id,
            value: value?.result.value ?? null,
            unit: metric.unit,
            precision: Math.min(metric.precision, 6),
          };
        }
        const item = { ...row, metric: individual };
        bytes += Buffer.byteLength(JSON.stringify(item));
        if (bytes > 500 * 1024) {
          if (!items.length) fail(503, "projection_too_large");
          break;
        }
        items.push(item);
      }
      const last = items.at(-1);
      const data: ReportList = {
        matchId: query.matchId,
        items,
        visibleReportCount: rows.length,
        nextCursor:
          last && start + items.length < rows.length
            ? cursors.encode({
                scope: cursorScope,
                revision: dataRevision,
                last: last.reportId,
              })
            : null,
      };
      const generatedAt = [
        schedule.generatedAt,
        ...revisions.map(({ updatedAt }) => updatedAt.toISOString()),
        ...items.flatMap(({ note }) =>
          note?.correctedAt ? [note.correctedAt] : [],
        ),
      ]
        .sort()
        .at(-1)!;
      return { data, dataRevision, generatedAt };
    });
  }
  return { reports };
}
