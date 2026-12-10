import type { OperationOutput } from "@lovat/contracts";
import type { Authorizer } from "../../platform/authorization.js";
import { canonical, digest } from "../../platform/crypto.js";
import { transaction, type Database } from "../../platform/database.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";
import type { PreferencesService } from "../preferences/service.js";
import { eventRankings } from "./rankings.js";
import { createEventScheduleService } from "./schedule.js";

type Home = OperationOutput<"events.home">;
type Schedule = OperationOutput<"events.matches">;
type Rankings = OperationOutput<"events.rankings">;

export function eventHome(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
  revisionKey: string,
): RouteBinding {
  const readRankings = eventRankings(db, preferences, revisionKey).handle;
  return {
    operationId: "events.home",
    authentication: "session",
    validator: true,
    repeatedQueries: { sourceWorkspaceIds: 50 },
    async handle(context) {
      const state = session(context);
      preferences.get(state);
      const eventId = context.params.eventId;
      const teamNumber = state.workspace!.teamNumber;
      const selection = await transaction(db, async (tx) => {
        await authorizer.lockCurrent(tx, state);
        const mapping = await tx.appResourceMapping.findUnique({
          where: { id: eventId },
        });
        if (mapping?.kind !== "event") fail(404, "resource_not_found");
        const tournamentKey = mapping.legacyKey;
        const fields = { key: true, competitionLevel: true } as const;
        const matchOrder = [
          { displayOrder: "asc" },
          { scheduledTime: "asc" },
          { key: "asc" },
        ] as const;
        const [
          team,
          live,
          upcoming,
          latest,
          ownUpcoming,
          ownPlayed,
          ownUnresolved,
        ] = await Promise.all([
          tx.team.findFirst({
            where: {
              number: teamNumber,
              registeredTeam: { teamApproved: true, emailVerified: true },
            },
            select: { name: true },
          }),
          tx.match.findFirst({
            where: {
              tournamentKey,
              status: "IN_PROGRESS",
              actualTime: { not: null },
            },
            orderBy: [...matchOrder],
            select: fields,
          }),
          tx.match.findFirst({
            where: { tournamentKey, status: "SCHEDULED" },
            orderBy: [...matchOrder],
            select: fields,
          }),
          tx.match.findFirst({
            where: {
              tournamentKey,
              status: "COMPLETED",
              AND: [
                { alliances: { some: { color: "RED", score: { gte: 0 } } } },
                { alliances: { some: { color: "BLUE", score: { gte: 0 } } } },
              ],
            },
            orderBy: [
              { postResultTime: { sort: "desc", nulls: "last" } },
              { displayOrder: { sort: "desc", nulls: "last" } },
              { key: "desc" },
            ],
            select: fields,
          }),
          tx.match.findFirst({
            where: {
              tournamentKey,
              status: "SCHEDULED",
              teamSlots: { some: { teamNumber } },
            },
            orderBy: [...matchOrder],
            select: fields,
          }),
          tx.match.count({
            where: {
              tournamentKey,
              status: "COMPLETED",
              teamSlots: { some: { teamNumber } },
            },
          }),
          tx.match.count({
            where: {
              tournamentKey,
              status: "IN_PROGRESS",
              teamSlots: { some: { teamNumber } },
            },
          }),
        ]);
        const teamKey = String(teamNumber);
        const selectedTeam = team
          ? {
              teamId: (await resourceIds(tx, "team", [teamKey])).get(teamKey)!,
              teamNumber,
              name: team.name,
              mediaId: null,
            }
          : null;
        return {
          selectedTeam,
          live,
          upcoming,
          latest,
          ownUpcoming: selectedTeam ? ownUpcoming : null,
          ownPlayed,
          ownUnresolved,
        };
      });
      const current = selection.live ?? selection.upcoming ?? selection.latest;
      const desired = [current, selection.ownUpcoming].filter(
        (match) => match !== null,
      );
      const keys = desired.map((match) => match.key);
      const [ranked, scheduled] = await Promise.all([
        readRankings({ ...context, query: { limit: "4", mode: "official" } }),
        createEventScheduleService(
          db,
          authorizer,
          preferences,
          revisionKey,
          keys,
        )(state, {
          eventId,
          sourceWorkspaceIds: context.repeatedQuery?.sourceWorkspaceIds,
        }),
      ]);
      const rankings = ranked.data as Rankings;
      const schedule = scheduled.data as Schedule;
      const matches = schedule.items.flatMap((item) =>
        item.kind === "match" ? [item.match] : [],
      );
      // The reusable schedule adapter owns opaque match IDs. Resolve only the
      // selected cards for the projection rather than inferring identity by score or label.
      const ids = await resourceIds(
        db,
        "match",
        desired.map((match) => match.key),
      );
      const lookup = (key: string | undefined) =>
        key
          ? (matches.find((match) => match.matchId === ids.get(key)) ?? null)
          : null;
      const currentMatch = lookup(current?.key);
      const candidate = lookup(selection.ownUpcoming?.key);
      const nextTeamMatch =
        candidate?.status === "scheduled" ? candidate : null;
      const reason =
        currentMatch?.status === "in_progress" && currentMatch.actualStartAt
          ? "observed_live"
          : currentMatch?.status === "scheduled"
            ? "next_scheduled"
            : currentMatch?.status === "completed"
              ? "latest_result"
              : null;
      const generatedAt = [ranked.generatedAt, scheduled.generatedAt]
        .flatMap((time) => (time ? [time] : []))
        .sort()
        .at(-1);
      const data: Home = {
        event: schedule.event,
        selectedTeam: selection.selectedTeam,
        currentMatch:
          currentMatch && reason ? { reason, match: currentMatch } : null,
        nextTeamMatch,
        nextTeamMatchState: !selection.selectedTeam
          ? "no_team_selected"
          : nextTeamMatch
            ? "available"
            : selection.ownPlayed &&
                !selection.ownUnresolved &&
                !selection.ownUpcoming
              ? "all_complete"
              : "not_scheduled",
        leadingTeams: rankings.items
          .filter(
            (row): row is Home["leadingTeams"][number] => "criteria" in row,
          )
          .slice(0, 4),
        rankingStatus:
          rankings.status === "available"
            ? "published"
            : rankings.status === "not_published"
              ? "not_published"
              : "unavailable",
        freshness: schedule.freshness,
      };
      return {
        data,
        generatedAt,
        dataRevision: digest(
          canonical([
            data,
            ranked.dataRevision ?? null,
            scheduled.dataRevision ?? null,
          ]),
        ),
      };
    },
  };
}
