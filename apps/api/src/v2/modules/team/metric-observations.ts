import type { AnalysisResponse } from "@lovat/api";
import type { OperationOutput } from "@lovat/contracts";
import { canonical, digest } from "../../platform/crypto.js";
import type { Transaction } from "../../platform/database.js";
import type { cursorCodec } from "../../platform/http.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteContext } from "../../platform/routes.js";
import { labelFor } from "../events/schedule.js";

type Detail = OperationOutput<"team.metric.detail">;
type Timeline = NonNullable<AnalysisResponse["teams"][string]["timeline"]>;

export async function metricObservations(
  tx: Transaction,
  input: {
    context: RouteContext;
    cursor: ReturnType<typeof cursorCodec>;
    timeline: Timeline;
    limit: number;
    team: Detail["team"];
    scope: Detail["scope"];
    metricId: string;
    inputRevision: string;
    eventKeys: string[];
    sourceTeams: number[];
    gameId: string;
    gameVersion: number;
  },
): Promise<Pick<Detail, "items" | "nextCursor">> {
  const { context, cursor, timeline, team, scope, metricId, limit } = input;
  if (timeline.length > 5000) fail(503, "projection_too_large");

  const eventId = new Map(
    input.eventKeys.map((key, index) => [key, scope.eventIds[index]]),
  );
  const eventOrder = new Map(input.eventKeys.map((key, index) => [key, index]));
  const bySlot = new Map(timeline.map((point) => [point.matchKey, point]));
  const slots = await tx.teamMatchData.findMany({
    where: { teamNumber: team.teamNumber, key: { in: [...bySlot.keys()] } },
    select: {
      key: true,
      tournamentKey: true,
      matchKey: true,
      matchType: true,
      matchNumber: true,
      match: { select: { displayOrder: true, setNumber: true } },
      tournament: { select: { name: true } },
    },
  });
  if (slots.length !== timeline.length) fail(409, "revision_changed");
  const ordered = slots
    .map((slot) => {
      const level =
        slot.matchType === "QUALIFICATION" ? "qualification" : "playoff";
      const fallback =
        slot.tournamentKey +
        "_" +
        (level === "qualification" ? "qm" : "em") +
        slot.matchNumber;
      return {
        slot,
        matchKey: slot.matchKey ?? fallback,
        matchLabel: labelFor(
          level,
          slot.matchNumber,
          slot.match?.setNumber ?? null,
        ),
        participantKey: JSON.stringify([
          slot.tournamentKey,
          String(team.teamNumber),
        ]),
        observationId: digest(canonical([metricId, team.teamId, slot.key])),
      };
    })
    .sort(
      (a, b) =>
        (eventOrder.get(a.slot.tournamentKey) ?? Infinity) -
          (eventOrder.get(b.slot.tournamentKey) ?? Infinity) ||
        (a.slot.match?.displayOrder ?? a.slot.matchNumber) -
          (b.slot.match?.displayOrder ?? b.slot.matchNumber) ||
        a.matchKey.localeCompare(b.matchKey) ||
        a.observationId.localeCompare(b.observationId),
    );
  const cursorScope = digest(
    canonical([
      session(context).identityId,
      team.teamId,
      scope,
      metricId,
      limit,
    ]),
  );
  const revision = digest(canonical([input.inputRevision, ordered]));
  let start = 0;
  if (context.query.cursor) {
    const saved = cursor.decode<{
      scope: string;
      revision: string;
      last: string;
    }>(context.query.cursor);
    if (saved.scope !== cursorScope) fail(400, "invalid_cursor");
    if (saved.revision !== revision) fail(409, "cursor_expired");
    const index = ordered.findIndex(
      ({ observationId }) => observationId === saved.last,
    );
    if (index < 0) fail(409, "cursor_expired");
    start = index + 1;
  }
  const page = ordered.slice(start, start + limit);
  const keys = page.map(({ slot }) => slot.key);
  const filter = {
    training: false,
    reliability: {
      in: ["VERIFIED", "UNVERIFIED"] as ("VERIFIED" | "UNVERIFIED")[],
    },
    scouter: { sourceTeamNumber: { in: input.sourceTeams } },
  };
  const gameFilter = {
    ...filter,
    seasonYear: scope.season,
    gameId: input.gameId,
    gameVersion: input.gameVersion,
  };
  const legacy = input.gameId === "frc-2026" && input.gameVersion === 1;
  const [reports, matches, participants] = await Promise.all([
    legacy
      ? tx.teamMatchData
          .findMany({
            where: { key: { in: keys } },
            select: {
              key: true,
              scoutReports: {
                where: filter,
                take: 100,
                orderBy: { uuid: "asc" },
                select: { uuid: true },
              },
              _count: { select: { scoutReports: { where: filter } } },
            },
          })
          .then((rows) =>
            rows.map((row) => ({
              key: row.key,
              ids: row.scoutReports.map(({ uuid }) =>
                JSON.stringify(["legacy", uuid]),
              ),
              count: row._count.scoutReports,
            })),
          )
      : tx.teamMatchData
          .findMany({
            where: { key: { in: keys } },
            select: {
              key: true,
              gameReports: {
                where: gameFilter,
                take: 100,
                orderBy: { uuid: "asc" },
                select: { uuid: true },
              },
              _count: { select: { gameReports: { where: gameFilter } } },
            },
          })
          .then((rows) =>
            rows.map((row) => ({
              key: row.key,
              ids: row.gameReports.map(({ uuid }) =>
                JSON.stringify(["game", uuid]),
              ),
              count: row._count.gameReports,
            })),
          ),
    resourceIds(
      tx,
      "match",
      page.map((row) => row.matchKey),
    ),
    resourceIds(
      tx,
      "participant",
      page.map((row) => row.participantKey),
    ),
  ]);
  const reportIds = await resourceIds(
    tx,
    "report",
    reports.flatMap(({ ids }) => ids),
  );
  const reportsBySlot = new Map(reports.map((row) => [row.key, row]));
  const items: Detail["items"] = page.map(
    ({ slot, matchLabel, observationId, matchKey, participantKey }) => {
      const point = bySlot.get(slot.key)?.metrics[metricId];
      const value =
        typeof point?.value === "number" && Number.isFinite(point.value)
          ? point.value
          : null;
      const contribution = reportsBySlot.get(slot.key);
      const reportCount = contribution?.count ?? 0;
      const ids = contribution?.ids.map((key) => reportIds.get(key)!) ?? [];
      return {
        observationId,
        eventId: eventId.get(slot.tournamentKey)!,
        eventLabel: slot.tournament.name,
        matchId: matches.get(matchKey)!,
        matchLabel,
        participantId: participants.get(participantKey)!,
        robotBuildId: null,
        value,
        availability: value === null ? "missing" : "available",
        reportCount,
        reportIds: ids,
        reportIdsTruncated: ids.length < reportCount,
      };
    },
  );
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      last && start + items.length < ordered.length
        ? cursor.encode({
            scope: cursorScope,
            revision,
            last: last.observationId,
          })
        : null,
  };
}
