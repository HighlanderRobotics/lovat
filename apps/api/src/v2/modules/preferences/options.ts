import type { Prisma } from "@lovat/db";
import type { Database } from "../../platform/database.js";
import { cursorCodec } from "../../platform/http.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";
import { allows, authorizedWorkspaceSources } from "../../platform/sources.js";
import type { PreferencesService } from "./service.js";

export function preferenceOptions(
  db: Database,
  preferences: PreferencesService,
  revisionKey: string,
): RouteBinding {
  const codec = cursorCodec(revisionKey);
  return {
    operationId: "preferences.options",
    authentication: "session",
    queries: ["kind", "season", "q", "cursor", "limit"],
    async handle(context) {
      const state = session(context);
      const prefs = preferences.get(state);
      const { kind } = context.query;
      const q = context.query.q?.trim() ?? "";
      const limit = Number(context.query.limit ?? "30");
      const season = Number(context.query.season);
      if (
        (kind !== "current_events" &&
          kind !== "source_teams" &&
          kind !== "source_tournaments") ||
        !/^[1-2]\d{3}$/.test(context.query.season ?? "") ||
        !Number.isInteger(season) ||
        season < 1992 ||
        season > 2200 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 50 ||
        q.length > 80
      ) {
        fail(400, "invalid_request");
      }

      const viewer = state.workspace!.id;
      const cursorContext = [
        state.identityId,
        viewer,
        state.revision,
        prefs.revision,
        kind,
        season,
        q,
      ];
      const previous = context.query.cursor
        ? codec.decode<{ context: string[]; last: string; expires: number }>(
            context.query.cursor,
          )
        : undefined;
      if (
        previous &&
        JSON.stringify(previous.context) !== JSON.stringify(cursorContext)
      )
        fail(400, "invalid_cursor");
      if (previous && previous.expires <= Date.now())
        fail(409, "cursor_expired");
      const next = (last: string | undefined, hasMore: boolean) =>
        hasMore && last
          ? codec.encode({
              context: cursorContext,
              last,
              expires: Date.now() + 300000,
            })
          : null;

      const grants = authorizedWorkspaceSources(viewer);
      const eligible = { emailVerified: true, teamApproved: true };
      if (kind === "source_teams") {
        const workspaces = await db.appWorkspace.findMany({
          where: grants,
          select: { id: true, legacyTeamNumber: true },
          take: 10001,
        });
        if (workspaces.length > 10000) fail(503, "projection_too_large");
        const ids = new Map(
          workspaces.map((row) => [row.legacyTeamNumber, row.id]),
        );
        const rows = await db.registeredTeam.findMany({
          where: {
            ...eligible,
            number: {
              in: [...ids.keys()],
              ...(previous && { gt: Number(previous.last) }),
            },
            ...(q &&
              (/^\d+$/.test(q) && Number(q) <= 2147483647
                ? {
                    number: {
                      in: [...ids.keys()],
                      equals: Number(q),
                      ...(previous && { gt: Number(previous.last) }),
                    },
                  }
                : { team: { name: { contains: q, mode: "insensitive" } } })),
          },
          select: { number: true, team: { select: { name: true } } },
          orderBy: { number: "asc" },
          take: limit + 1,
        });
        const page = rows.slice(0, limit);
        return {
          data: {
            kind,
            items: page.map((row) => ({
              label: row.team.name,
              secondaryLabel: String(row.number),
              teamNumber: row.number,
              sourceWorkspaceId: ids.get(row.number),
              selected: allows(prefs.teamSourceRule, row.number),
              available: true,
            })),
            nextCursor: next(
              page.at(-1)?.number.toString(),
              rows.length > limit,
            ),
          },
        };
      }

      const filter: Prisma.TournamentWhereInput = {
        seasonYear: season,
        ...(q && {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { key: { contains: q.toLowerCase() } },
          ],
        }),
      };
      if (kind === "source_tournaments") {
        const workspaces = await db.appWorkspace.findMany({
          where: grants,
          select: { legacyTeamNumber: true },
          take: 10001,
        });
        if (workspaces.length > 10000) fail(503, "projection_too_large");
        const visibleReport = {
          training: false,
          scouter: {
            sourceTeamNumber: {
              in: workspaces.map(({ legacyTeamNumber }) => legacyTeamNumber),
            },
            sourceTeam: eligible,
          },
        };
        filter.teamMatchData = {
          some: {
            matchType: { not: "PRACTICE" },
            OR: [
              { scoutReports: { some: visibleReport } },
              { gameReports: { some: visibleReport } },
            ],
          },
        };
      }
      if (
        previous &&
        !(await db.tournament.findFirst({
          where: { AND: [filter, { key: previous.last }] },
          select: { key: true },
        }))
      )
        fail(409, "cursor_expired");
      const rows = await db.tournament.findMany({
        where: filter,
        select: { key: true, name: true, startDate: true },
        orderBy: [
          { startDate: { sort: "desc", nulls: "last" } },
          { key: "asc" },
        ],
        ...(previous && { cursor: { key: previous.last }, skip: 1 }),
        take: limit + 1,
      });
      const page = rows.slice(0, limit);
      const ids = await resourceIds(
        db,
        "event",
        page.map(({ key }) => key),
      );
      return {
        data: {
          kind,
          items: page.map((row) => ({
            label: row.name,
            ...(row.startDate && {
              secondaryLabel: row.startDate.toISOString().slice(0, 10),
            }),
            eventId: ids.get(row.key),
            ...(kind === "source_tournaments" && { tournamentKey: row.key }),
            selected:
              kind === "current_events"
                ? ids.get(row.key) === prefs.currentEventId
                : allows(prefs.tournamentSourceRule, row.key),
            available: true,
          })),
          nextCursor: next(page.at(-1)?.key, rows.length > limit),
        },
      };
    },
  };
}
