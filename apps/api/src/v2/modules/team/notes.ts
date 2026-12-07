import type { OperationOutput } from "@lovat/contracts";
import type { Authorizer } from "../../platform/authorization.js";
import { canonical, digest } from "../../platform/crypto.js";
import { transaction, type Database } from "../../platform/database.js";
import { cursorCodec } from "../../platform/http.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";
import { labelFor } from "../events/schedule.js";
import type { PreferencesService } from "../preferences/service.js";
import { capturedNote, noteRevision } from "../reports/source.js";
import { scopeArrays, scopeQueries, teamScope } from "./scope.js";

type Notes = OperationOutput<"team.notes">;
const projectionLimit = 5000;
const capture = {
  uuid: true,
  startTime: true,
  scouter: { select: { name: true, sourceTeamNumber: true } },
  teamMatchData: {
    select: {
      tournamentKey: true,
      matchKey: true,
      matchNumber: true,
      matchType: true,
      match: { select: { displayOrder: true, setNumber: true } },
    },
  },
} as const;

function matchKey(slot: {
  matchType: string;
  matchKey: string | null;
  tournamentKey: string;
  matchNumber: number;
}) {
  const prefix =
    slot.matchType === "QUALIFICATION"
      ? "qm"
      : slot.matchType === "PRACTICE"
        ? "pm"
        : "em";
  return slot.matchKey ?? slot.tournamentKey + "_" + prefix + slot.matchNumber;
}

export function teamNotes(
  db: Database,
  auth: Authorizer,
  preferences: PreferencesService,
  revisionKey: string,
): RouteBinding {
  const cursor = cursorCodec(revisionKey);
  return {
    operationId: "team.notes",
    authentication: "session",
    validator: true,
    queries: [...scopeQueries, "limit", "cursor"],
    repeatedQueries: scopeArrays,
    async handle(context) {
      const state = session(context);
      const rawLimit = context.query.limit ?? "50";
      const limit = Number(rawLimit);
      if (!/^\d{1,3}$/.test(rawLimit) || limit < 1 || limit > 100)
        fail(400, "invalid_query");

      return transaction(db, async (tx) => {
        await auth.lockCurrent(tx, state);
        const { team, scope, events, sources } = await teamScope(
          tx,
          context,
          preferences,
        );
        const where = {
          training: false,
          scouter: {
            sourceTeamNumber: { in: sources.map(({ team }) => team) },
          },
          teamMatchData: {
            teamNumber: team.teamNumber,
            tournamentKey: { in: events.map(({ key }) => key) },
          },
        };
        const [legacy, game] =
          sources.length && events.length
            ? await Promise.all([
                tx.scoutReport.findMany({
                  where,
                  take: projectionLimit + 1,
                  select: {
                    ...capture,
                    notes: true,
                    submittedAt: true,
                    inProgress: { select: { submittedAt: true } },
                  },
                }),
                tx.gameReport.findMany({
                  where: { ...where, seasonYear: scope.season },
                  take: projectionLimit + 1,
                  select: { ...capture, data: true, createdAt: true },
                }),
              ])
            : ([[], []] as const);
        if (legacy.length + game.length > projectionLimit)
          fail(503, "projection_too_large");

        const reports = [
          ...legacy.map((row) => ({
            ...row,
            original: row.notes,
            submitted:
              row.submittedAt ?? row.inProgress?.submittedAt ?? row.startTime,
            key: JSON.stringify(["legacy", row.uuid]),
          })),
          ...game.map((row) => ({
            ...row,
            original: capturedNote(row.data),
            submitted: row.createdAt,
            key: JSON.stringify(["game", row.uuid]),
          })),
        ];
        const mappings = await tx.appResourceMapping.findMany({
          where: {
            kind: "report",
            legacyKey: { in: reports.map(({ key }) => key) },
          },
          select: {
            id: true,
            legacyKey: true,
            reportCorrections: {
              orderBy: { revision: "desc" },
              take: 1,
              select: {
                revision: true,
                text: true,
                createdAt: true,
                originalSubmittedAt: true,
              },
            },
          },
        });
        const mappingByKey = new Map(
          mappings.map((row) => [row.legacyKey, row]),
        );
        const nonempty = reports.filter(
          ({ original, key }) =>
            (
              mappingByKey.get(key)?.reportCorrections[0]?.text ?? original
            ).trim().length > 0,
        );
        const [reportIds, matchIds] = await Promise.all([
          resourceIds(
            tx,
            "report",
            nonempty.map(({ key }) => key),
          ),
          resourceIds(
            tx,
            "match",
            nonempty.map(({ teamMatchData }) => matchKey(teamMatchData)),
          ),
        ]);
        const eventByKey = new Map(
          events.map((event, order) => [event.key, { ...event, order }]),
        );
        const sourceByTeam = new Map(
          sources.map((source) => [source.team, source]),
        );
        let generatedAt = new Date(Date.UTC(scope.season, 0, 1)).toISOString();
        const rows = nonempty.map((row) => {
          const event = eventByKey.get(row.teamMatchData.tournamentKey)!;
          const source = sourceByTeam.get(row.scouter.sourceTeamNumber)!;
          const correction = mappingByKey.get(row.key)?.reportCorrections[0];
          const own = source.id === state.workspace!.id;
          const submittedAt = (
            correction?.originalSubmittedAt ?? row.submitted
          ).toISOString();
          const correctedAt = correction?.createdAt.toISOString() ?? null;
          const changedAt = correctedAt ?? submittedAt;
          if (changedAt > generatedAt) generatedAt = changedAt;
          const reportId = reportIds.get(row.key)!;
          const slot = row.teamMatchData;
          const level =
            slot.matchType === "QUALIFICATION"
              ? "qualification"
              : slot.matchType === "PRACTICE"
                ? "practice"
                : "playoff";
          const note: Notes["items"][number] = {
            noteId: reportId,
            reportId,
            eventId: event.id,
            eventLabel: event.name,
            matchId: matchIds.get(matchKey(slot))!,
            matchLabel: labelFor(
              level,
              slot.matchNumber,
              slot.match?.setNumber ?? null,
            ),
            text: (correction?.text ?? row.original).replaceAll("\r\n", "\n"),
            attribution: {
              sourceWorkspace: {
                workspaceId: source.id,
                displayName: source.name,
                teamNumber: source.team,
              },
              scouter:
                own && row.scouter.name
                  ? { displayName: row.scouter.name, attributionKind: "named" }
                  : { displayName: "Scouter", attributionKind: "unknown" },
              observedAt: row.startTime.toISOString(),
              submittedAt,
            },
            noteRevision: correction
              ? String(correction.revision)
              : noteRevision(row.original, row.submitted),
            correctedAt,
            canEditNotes: own && state.role === "admin",
          };
          return {
            eventOrder: event.order,
            matchOrder: slot.match?.displayOrder ?? slot.matchNumber,
            note,
          };
        });
        rows.sort(
          (a, b) =>
            a.eventOrder - b.eventOrder ||
            a.matchOrder - b.matchOrder ||
            a.note.reportId.localeCompare(b.note.reportId),
        );
        const all = rows.map(({ note }) => note);
        const queryScope = digest(
          canonical([state.identityId, team.teamId, scope, limit]),
        );
        const dataRevision = digest(canonical([team, scope, all]));
        let start = 0;
        if (context.query.cursor) {
          const saved = cursor.decode<{
            scope: string;
            revision: string;
            last: string;
          }>(context.query.cursor);
          if (saved.scope !== queryScope) fail(400, "invalid_cursor");
          if (saved.revision !== dataRevision) fail(409, "cursor_expired");
          const index = all.findIndex(({ noteId }) => noteId === saved.last);
          if (index < 0) fail(409, "cursor_expired");
          start = index + 1;
        }
        const items = all.slice(start, start + limit);
        const last = items.at(-1);
        const data: Notes = {
          team,
          scope,
          items,
          nextCursor:
            last && start + items.length < all.length
              ? cursor.encode({
                  scope: queryScope,
                  revision: dataRevision,
                  last: last.noteId,
                })
              : null,
        };
        return { data, generatedAt, dataRevision };
      });
    },
  };
}
