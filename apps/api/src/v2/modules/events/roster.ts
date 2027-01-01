import type { Database } from "../../platform/database.js";
import { canonical, digest } from "../../platform/crypto.js";
import { cursorCodec } from "../../platform/http.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";
import type { PreferencesService } from "../preferences/service.js";

export function eventRoster(
  db: Database,
  preferences: PreferencesService,
  revisionKey: string,
): RouteBinding {
  const cursor = cursorCodec(revisionKey);
  return {
    operationId: "events.teams",
    authentication: "session",
    queries: ["limit", "cursor"],
    validator: true,
    async handle(context) {
      const state = session(context);
      preferences.get(state);
      const eventId = context.params.eventId;
      const limit = Number(context.query.limit ?? 50);
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        fail(400, "invalid_query");
      const mapping = await db.appResourceMapping.findUnique({
        where: { id: eventId },
      });
      if (mapping?.kind !== "event") fail(404, "resource_not_found");
      const event = await db.tournament.findUnique({
        where: { key: mapping.legacyKey },
        select: {
          name: true,
          seasonYear: true,
          timezone: true,
          startDate: true,
          endDate: true,
          officialDataUpdatedAt: true,
          robotBuilds: {
            select: { id: true, teamNumber: true, displayName: true },
          },
          teams: {
            orderBy: { teamNumber: "asc" },
            select: { teamNumber: true, team: { select: { name: true } } },
            take: 1001,
          },
        },
      });
      if (!event) fail(404, "resource_not_found");
      if (
        !event.seasonYear ||
        !event.timezone ||
        !event.startDate ||
        !event.endDate ||
        !event.officialDataUpdatedAt
      )
        fail(503, "projection_unavailable");
      if (event.teams.length > 1000) fail(503, "projection_too_large");
      const ref = {
        eventId,
        name: event.name,
        season: event.seasonYear,
        timeZone: event.timezone,
        startsOn: event.startDate.toISOString().slice(0, 10),
        endsOn: event.endDate.toISOString().slice(0, 10),
      };
      const rosterRevision = digest(
        canonical({
          event: ref,
          roster: event.teams,
          robotBuilds: event.robotBuilds,
        }),
      );
      let start = 0;
      if (context.query.cursor) {
        const saved = cursor.decode<{
          subject: string;
          eventId: string;
          rosterRevision: string;
          last: number;
        }>(context.query.cursor);
        if (
          saved.subject !== state.identityId ||
          saved.eventId !== eventId ||
          !Number.isInteger(saved.last)
        ) {
          fail(400, "invalid_cursor");
        }
        if (saved.rosterRevision !== rosterRevision)
          fail(409, "cursor_expired");
        const position = event.teams.findIndex(
          ({ teamNumber }) => teamNumber === saved.last,
        );
        if (position < 0) fail(409, "cursor_expired");
        start = position + 1;
      }
      const page = event.teams.slice(start, start + limit);
      const numberKeys = page.map(({ teamNumber }) => String(teamNumber));
      const participantKeys = numberKeys.map((number) =>
        JSON.stringify([mapping.legacyKey, number]),
      );
      const [teams, participants] = await Promise.all([
        resourceIds(db, "team", numberKeys),
        resourceIds(db, "participant", participantKeys),
      ]);
      const last = page.at(-1);
      const builds = new Map(
        event.robotBuilds.map((row) => [row.teamNumber, row]),
      );
      return {
        generatedAt: event.officialDataUpdatedAt.toISOString(),
        dataRevision: rosterRevision,
        data: {
          event: ref,
          rosterRevision,
          items: page.map((row, index) => ({
            participantId: participants.get(participantKeys[index]),
            team: {
              teamId: teams.get(numberKeys[index]),
              teamNumber: row.teamNumber,
              name: builds.get(row.teamNumber)?.displayName ?? row.team.name,
              mediaId: null,
            },
            robotBuildId: builds.get(row.teamNumber)?.id ?? null,
          })),
          nextCursor:
            last && start + page.length < event.teams.length
              ? cursor.encode({
                  subject: state.identityId,
                  eventId,
                  rosterRevision,
                  last: last.teamNumber,
                })
              : null,
        },
      };
    },
  };
}
