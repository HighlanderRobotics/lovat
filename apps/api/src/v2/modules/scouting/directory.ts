import { canonical, digest } from "../../platform/crypto.js";
import type {
  Authorizer,
  Authorization,
} from "../../platform/authorization.js";
import {
  transaction,
  type Database,
  type Transaction,
} from "../../platform/database.js";
import { cursorCodec } from "../../platform/http.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";
import {
  session,
  type RouteBinding,
  type RouteContext,
} from "../../platform/routes.js";
import { reportCaptureRevision } from "../reports/source.js";
import type { PreferencesService } from "../preferences/service.js";

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const normalized = (text: string) => text.normalize("NFKC").toLowerCase();

export function scoutingDirectory(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
  revisionKey: string,
): RouteBinding[] {
  const cursor = cursorCodec(revisionKey);

  function options(context: RouteContext) {
    const q = normalized((context.query.q ?? "").trim());
    const limit = Number(context.query.limit ?? 50);
    if (
      [...q].length > 120 ||
      !/^\d{1,3}$/.test(context.query.limit ?? "50") ||
      limit < 1 ||
      limit > 100
    )
      fail(400, "invalid_query");
    return { q, limit };
  }
  async function scope(tx: Transaction, state: Authorization, eventId: string) {
    await authorizer.lockCurrent(tx, state);
    const mapping = await tx.appResourceMapping.findUnique({
      where: { id: eventId },
    });
    if (mapping?.kind !== "event") fail(404, "resource_not_found");
    const event = await tx.tournament.findUnique({
      where: { key: mapping.legacyKey },
      select: {
        key: true,
        officialDataUpdatedAt: true,
        startDate: true,
        seasonYear: true,
      },
    });
    if (!event) fail(404, "resource_not_found");
    if (!event.seasonYear || !event.startDate)
      fail(503, "projection_unavailable");
    return {
      event,
      teamNumber: state.workspace!.teamNumber,
      baseline: event.officialDataUpdatedAt ?? event.startDate,
    };
  }
  function page<T>(
    context: RouteContext,
    state: Authorization,
    items: T[],
    id: (item: T) => string,
    limit: number,
    key: string,
  ) {
    const { cursor: input, ...filters } = context.query;
    const revision = digest(canonical(items));
    const binding = digest(
      canonical([
        key,
        state.workspace!.id,
        state.identityId,
        context.params.eventId,
        filters,
      ]),
    );
    let start = 0;
    if (input) {
      const token = cursor.decode<{
        binding: string;
        revision: string;
        last: string;
      }>(input);
      if (token.binding !== binding) fail(400, "invalid_cursor");
      if (token.revision !== revision) fail(409, "cursor_expired");
      const index = items.findIndex((row) => id(row) === token.last);
      if (index < 0) fail(409, "cursor_expired");
      start = index + 1;
    }
    const rows = items.slice(start, start + limit);
    const last = rows.at(-1);
    return {
      rows,
      revision,
      nextCursor:
        last && start + rows.length < items.length
          ? cursor.encode({ binding, revision, last: id(last) })
          : null,
    };
  }
  const slot = {
    tournamentKey: true,
    matchKey: true,
    teamNumber: true,
    matchNumber: true,
    matchType: true,
    alliance: true,
    station: true,
    team: { select: { name: true } },
  } as const;
  const scout = { select: { uuid: true, name: true } } as const;

  return [
    {
      operationId: "scouting.assignees",
      authentication: "session",
      validator: true,
      queries: ["q", "limit", "cursor"],
      async handle(context) {
        const state = session(context);
        preferences.get(state);
        const { q, limit } = options(context);
        return transaction(db, async (tx) => {
          const { teamNumber, baseline } = await scope(
            tx,
            state,
            context.params.eventId,
          );
          const roster = await tx.scouter.findMany({
            where: { sourceTeamNumber: teamNumber, archived: false },
            select: { uuid: true, name: true },
            take: 1001,
          });
          if (roster.length > 1000) fail(503, "projection_too_large");
          const available = roster
            .map((entry) => ({
              scouterId: entry.uuid,
              displayName: entry.name ?? "Scouter",
              eligible: true,
              archived: false,
            }))
            .filter((entry) => normalized(entry.displayName).includes(q))
            .sort(
              (a, b) =>
                compare(normalized(a.displayName), normalized(b.displayName)) ||
                compare(a.scouterId, b.scouterId),
            );
          const { rows, revision, nextCursor } = page(
            context,
            state,
            available,
            (entry) => entry.scouterId,
            limit,
            "assignees",
          );
          return {
            data: { items: rows, nextCursor },
            generatedAt: baseline.toISOString(),
            dataRevision: revision,
          };
        });
      },
    },
    {
      operationId: "scouting.responses",
      authentication: "session",
      validator: true,
      queries: [
        "q",
        "matchId",
        "teamId",
        "scouterId",
        "station",
        "flaggedByMe",
        "limit",
        "cursor",
      ],
      async handle(context) {
        const state = session(context);
        preferences.get(state);
        const { q, limit } = options(context);
        const { matchId, teamId, scouterId, station, flaggedByMe } =
          context.query;
        if (
          (station !== undefined && !/^[RB][1-3]$/.test(station)) ||
          (flaggedByMe !== undefined &&
            flaggedByMe !== "true" &&
            flaggedByMe !== "false") ||
          [matchId, teamId, scouterId].some(
            (id) => id !== undefined && (id.length < 1 || id.length > 128),
          )
        )
          fail(400, "invalid_query");
        return transaction(db, async (tx) => {
          const { event, teamNumber, baseline } = await scope(
            tx,
            state,
            context.params.eventId,
          );
          const where = {
            training: false,
            scouter: { sourceTeamNumber: teamNumber },
            teamMatchData: { tournamentKey: event.key },
          };
          const identity = await tx.appIdentity.findUniqueOrThrow({
            where: { id: state.identityId },
            select: { legacyUserId: true },
          });
          const [legacy, games, selectedMatch, selectedTeam, selectedScout] =
            await Promise.all([
              tx.scoutReport.findMany({
                where,
                take: 5001,
                select: {
                  uuid: true,
                  startTime: true,
                  submittedAt: true,
                  scouter: scout,
                  teamMatchData: { select: slot },
                  inProgress: {
                    select: { submittedAt: true, schemaVersion: true },
                  },
                  flaggedBy: {
                    where: { id: identity.legacyUserId ?? "" },
                    select: { id: true },
                    take: 1,
                  },
                },
              }),
              tx.gameReport.findMany({
                where,
                take: 5001,
                select: {
                  uuid: true,
                  startTime: true,
                  createdAt: true,
                  reportVersion: true,
                  scouter: scout,
                  teamMatchData: { select: slot },
                },
              }),
              matchId
                ? tx.appResourceMapping.findUnique({ where: { id: matchId } })
                : null,
              teamId
                ? tx.appResourceMapping.findUnique({ where: { id: teamId } })
                : null,
              scouterId
                ? tx.scouter.findFirst({
                    where: { uuid: scouterId, sourceTeamNumber: teamNumber },
                    select: { uuid: true },
                  })
                : null,
            ]);
          if (legacy.length + games.length > 5000)
            fail(503, "projection_too_large");
          if (
            matchId &&
            (selectedMatch?.kind !== "match" ||
              !selectedMatch.legacyKey.startsWith(event.key + "_"))
          )
            fail(422, "incompatible_filter");
          if (
            teamId &&
            (selectedTeam?.kind !== "team" ||
              !/^\d+$/.test(selectedTeam.legacyKey) ||
              !(await tx.teamTournament.findUnique({
                where: {
                  teamNumber_tournamentKey: {
                    teamNumber: Number(selectedTeam.legacyKey),
                    tournamentKey: event.key,
                  },
                },
              })))
          )
            fail(422, "incompatible_filter");
          if (scouterId && !selectedScout) fail(422, "incompatible_filter");
          const reports = [
            ...legacy.map((row) => ({
              ...row,
              kind: "legacy" as const,
              receivedAt:
                row.submittedAt ?? row.inProgress?.submittedAt ?? null,
              captureVersion: String(row.inProgress?.schemaVersion ?? 1),
              legacyFlag: Boolean(
                identity.legacyUserId &&
                identity.legacyUserId === row.flaggedBy[0]?.id,
              ),
            })),
            ...games.map((row) => ({
              ...row,
              kind: "game" as const,
              receivedAt: row.createdAt,
              captureVersion: String(row.reportVersion),
              legacyFlag: false,
            })),
          ];
          const flags = new Map(
            (
              await tx.appReportFlag.findMany({
                where: {
                  identityId: state.identityId,
                  reportId: { in: reports.map((r) => r.uuid) },
                },
                select: { reportId: true, isFlagged: true },
              })
            ).map((flag) => [flag.reportId, flag.isFlagged]),
          );
          const teamKeys = [
            ...new Set(
              reports.map((report) => String(report.teamMatchData.teamNumber)),
            ),
          ];
          const participantKey = (key: string) =>
            JSON.stringify([event.key, key]);
          const qualify = (type: string) =>
            type === "QUALIFICATION" ? "Q" : type === "PRACTICE" ? "P" : "E";
          const matchKey = (
            target: (typeof reports)[number]["teamMatchData"],
          ) =>
            target.matchKey ??
            event.key +
              "_" +
              qualify(target.matchType).toLowerCase() +
              "m" +
              target.matchNumber;
          const [teams, participants, matches] = await Promise.all([
            resourceIds(tx, "team", teamKeys),
            resourceIds(tx, "participant", teamKeys.map(participantKey)),
            resourceIds(
              tx,
              "match",
              reports.map((report) => matchKey(report.teamMatchData)),
            ),
          ]);
          const visible = reports
            .map((report) => {
              const target = report.teamMatchData;
              const key = String(target.teamNumber);
              return {
                reportId: report.uuid,
                matchId: matches.get(matchKey(target))!,
                matchLabel: qualify(target.matchType) + target.matchNumber,
                participantId: participants.get(participantKey(key))!,
                team: {
                  teamId: teams.get(key)!,
                  teamNumber: target.teamNumber,
                  name: target.team.name,
                  mediaId: null,
                },
                station:
                  target.alliance && target.station
                    ? target.alliance[0] + target.station
                    : null,
                scouter: {
                  scouterId: report.scouter.uuid,
                  displayName: report.scouter.name ?? "Scouter",
                },
                receivedAt: report.receivedAt?.toISOString() ?? null,
                capturedAt: report.startTime.toISOString(),
                captureRevision: reportCaptureRevision(report),
                reportSchemaVersion: report.captureVersion,
                isFlaggedByMe: flags.get(report.uuid) ?? report.legacyFlag,
              };
            })
            .filter(
              (report) =>
                (!matchId || report.matchId === matchId) &&
                (!teamId || report.team.teamId === teamId) &&
                (!scouterId || report.scouter.scouterId === scouterId) &&
                (!station || report.station === station) &&
                (flaggedByMe === undefined ||
                  report.isFlaggedByMe === (flaggedByMe === "true")) &&
                (!q ||
                  normalized(
                    report.matchLabel +
                      " " +
                      report.team.teamNumber +
                      " " +
                      report.scouter.displayName,
                  ).includes(q)),
            )
            .sort(
              (a, b) =>
                compare(b.receivedAt ?? "", a.receivedAt ?? "") ||
                compare(a.reportId, b.reportId),
            );
          const { rows, revision, nextCursor } = page(
            context,
            state,
            visible,
            (entry) => entry.reportId,
            limit,
            "responses",
          );
          return {
            data: { items: rows, nextCursor, reportRevision: revision },
            generatedAt:
              visible[0]?.receivedAt &&
              visible[0].receivedAt > baseline.toISOString()
                ? visible[0].receivedAt
                : baseline.toISOString(),
            dataRevision: revision,
          };
        });
      },
    },
  ];
}
