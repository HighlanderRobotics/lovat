import type { OperationOutput } from "@lovat/contracts";
import type {
  Authorizer,
  Authorization,
} from "../../platform/authorization.js";
import { canonical, digest } from "../../platform/crypto.js";
import { transaction, type Database } from "../../platform/database.js";
import { cursorCodec } from "../../platform/http.js";
import { fail } from "../../platform/problem.js";
import { createEventScheduleService } from "../events/schedule.js";
import type { PreferencesService } from "../preferences/service.js";
import { teamScope, type PageQuery, type TeamSelection } from "./scope.js";

type History = OperationOutput<"team.matches">;

export function createTeamMatchHistoryService(
  db: Database,
  auth: Authorizer,
  preferences: PreferencesService,
  revisionKey: string,
) {
  const cursor = cursorCodec(revisionKey);
  return async (
    state: Authorization,
    selection: TeamSelection & PageQuery & { level?: string },
  ) => {
    const { level = "qualification", limit: rawLimit = "50" } = selection;
    const limit = Number(rawLimit);
    if (
      !["qualification", "playoff", "practice"].includes(level) ||
      !/^\d{1,3}$/.test(rawLimit) ||
      limit < 1 ||
      limit > 100
    )
      fail(400, "invalid_query");

    return transaction(db, async (tx) => {
      await auth.lockCurrent(tx, state);
      const { team, scope, events } = await teamScope(
        tx,
        state,
        selection,
        preferences,
      );
      const participating = await tx.teamMatchData.groupBy({
        by: ["tournamentKey"],
        where: {
          teamNumber: team.teamNumber,
          tournamentKey: { in: events.map(({ key }) => key) },
          ...(level === "practice"
            ? { matchType: "PRACTICE", practiceScheduled: true }
            : {
                match: {
                  competitionLevel:
                    level === "qualification"
                      ? "QUALIFICATION"
                      : { not: "QUALIFICATION" },
                },
              }),
        },
      });
      const participatingKeys = new Set(
        participating.map(({ tournamentKey }) => tournamentKey),
      );
      const matches: History["items"] = [];
      let generatedAt = new Date(Date.UTC(scope.season, 0, 1)).toISOString();
      for (const event of events) {
        if (!participatingKeys.has(event.key)) continue;
        const schedule = await createEventScheduleService(
          db,
          auth,
          preferences,
          revisionKey,
          undefined,
          undefined,
          {
            tx,
            sourceWorkspaceIds: scope.sourceWorkspaceIds,
          },
        )(state, { eventId: event.id, level, teamId: team.teamId });
        for (const item of schedule.data.items) {
          if (item.kind === "match") matches.push(item.match);
        }
        if (schedule.generatedAt && schedule.generatedAt > generatedAt)
          generatedAt = schedule.generatedAt;
      }
      const queryScope = digest(
        canonical([state.identityId, team.teamId, scope, level, limit]),
      );
      const dataRevision = digest(
        canonical([team, scope, matches.map(({ revision }) => revision)]),
      );
      let start = 0;
      if (selection.cursor) {
        const saved = cursor.decode<{
          scope: string;
          revision: string;
          last: string;
        }>(selection.cursor);
        if (saved.scope !== queryScope) fail(400, "invalid_cursor");
        if (saved.revision !== dataRevision) fail(409, "cursor_expired");
        const index = matches.findIndex(
          ({ matchId }) => matchId === saved.last,
        );
        if (index < 0) fail(409, "cursor_expired");
        start = index + 1;
      }
      const items = matches.slice(start, start + limit);
      const last = items.at(-1);
      const data: History = {
        team,
        scope,
        items,
        nextCursor:
          last && start + items.length < matches.length
            ? cursor.encode({
                scope: queryScope,
                revision: dataRevision,
                last: last.matchId,
              })
            : null,
      };
      return { data, generatedAt, dataRevision };
    });
  };
}
