import { selectionSchema } from "../../../domain/allianceSelections.js";
import { canonical, digest } from "../../platform/crypto.js";
import type { Database } from "../../platform/database.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";
import type { PreferencesService } from "../preferences/service.js";

export function eventAlliances(
  db: Database,
  preferences: PreferencesService,
): RouteBinding {
  return {
    operationId: "events.alliances",
    authentication: "session",
    validator: true,
    async handle(context) {
      preferences.get(session(context));
      const eventId = context.params.eventId;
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
          allianceSelections: true,
          playoffType: true,
          robotBuilds: {
            select: { id: true, teamNumber: true, displayName: true },
          },
          teams: {
            select: { teamNumber: true, team: { select: { name: true } } },
            take: 1001,
          },
          matches: {
            where: { competitionLevel: { not: "QUALIFICATION" } },
            select: {
              key: true,
              displayOrder: true,
              competitionLevel: true,
              matchNumber: true,
              status: true,
              winningAlliance: true,
              teamSlots: { select: { teamNumber: true, alliance: true } },
            },
            orderBy: [{ displayOrder: "asc" }, { key: "asc" }],
            take: 101,
          },
        },
      });
      if (!event) fail(404, "resource_not_found");
      if (
        !event.seasonYear ||
        !event.timezone ||
        !event.startDate ||
        !event.endDate
      )
        fail(503, "projection_unavailable");
      if (event.teams.length > 1000 || event.matches.length > 100)
        fail(503, "projection_too_large");
      const parsed = selectionSchema.safeParse(event.allianceSelections);
      const selections = parsed.success ? parsed.data : [];
      const teamsByNumber = new Map(
        event.teams.map((entry) => [entry.teamNumber, entry.team]),
      );
      const builds = new Map(
        event.robotBuilds.map((row) => [row.teamNumber, row]),
      );
      const selected = new Set(
        selections
          .flatMap((alliance) => [
            ...alliance.teams,
            ...(alliance.backup ? [alliance.backup.in] : []),
          ])
          .filter((team) => teamsByNumber.has(team)),
      );
      const teamKeys = [...selected].map(String);
      const participantKey = (team: number) =>
        JSON.stringify([mapping.legacyKey, String(team)]);
      const allianceKeys = selections.map((_, index) =>
        JSON.stringify([mapping.legacyKey, index + 1]),
      );
      const [teams, participants, alliances, matches] = await Promise.all([
        resourceIds(db, "team", teamKeys),
        resourceIds(db, "participant", [...selected].map(participantKey)),
        resourceIds(db, "alliance", allianceKeys),
        resourceIds(
          db,
          "match",
          event.matches.map((match) => match.key),
        ),
      ]);
      function participant(team: number) {
        const info = teamsByNumber.get(team);
        if (!info) return null;
        return {
          participantId: participants.get(participantKey(team)),
          team: {
            teamId: teams.get(String(team)),
            teamNumber: team,
            name: builds.get(team)?.displayName ?? info.name,
            mediaId: null,
          },
          robotBuildId: builds.get(team)?.id ?? null,
          surrogate: false,
          disqualified: false,
        };
      }
      const activeTeams = selections.map((entry) => [
        ...entry.teams.filter((team) => team !== entry.backup?.out),
        ...(entry.backup ? [entry.backup.in] : []),
      ]);
      const supported = event.playoffType === 10 || event.playoffType === 11;
      const items = selections.map((entry, index) => {
        const group = activeTeams[index];
        const relevant =
          supported && group.length === 3 && new Set(group).size === 3
            ? event.matches.flatMap((match) =>
                (["RED", "BLUE"] as const).flatMap((color) => {
                  const slots = match.teamSlots.filter(
                    (slot) => slot.alliance === color,
                  );
                  if (
                    slots.length !== 3 ||
                    !group.every((team) =>
                      slots.some((slot) => slot.teamNumber === team),
                    )
                  )
                    return [];
                  if (
                    activeTeams.some(
                      (others, otherIndex) =>
                        otherIndex !== index &&
                        others.length === 3 &&
                        group.every((team) => others.includes(team)),
                    )
                  )
                    return [];
                  return [{ match, color }];
                }),
              )
            : [];
        const next = relevant.find(
          ({ match }) =>
            match.status === "SCHEDULED" || match.status === "IN_PROGRESS",
        )?.match;
        const finals = relevant.filter(
          ({ match }) =>
            match.competitionLevel === "FINAL" && match.status === "COMPLETED",
        );
        const wins = finals.filter(
          ({ match, color }) => match.winningAlliance === color,
        ).length;
        const losses = finals.filter(
          ({ match, color }) =>
            match.winningAlliance !== null && match.winningAlliance !== color,
        );
        const eliminated = losses.length >= 2 ? losses.at(-1)?.match : null;
        const playoffStatus =
          wins >= 2
            ? "winner"
            : eliminated
              ? "finalist"
              : next
                ? relevant.some(({ match }) => match.status !== "SCHEDULED")
                  ? "active"
                  : "not_started"
                : "unknown";
        const members = entry.teams.map((team, slot) => ({
          slot: slot + 1,
          role: slot === 0 ? "captain" : "pick",
          pickOrder: slot || null,
          participant: participant(team),
          active: team !== entry.backup?.out,
        }));
        if (entry.backup)
          members.push({
            slot: members.length + 1,
            role: "backup",
            pickOrder: null,
            participant: participant(entry.backup.in),
            active: true,
          });
        return {
          allianceId: alliances.get(allianceKeys[index]),
          number: index + 1,
          name: null,
          members,
          playoffStatus,
          nextMatchId:
            !eliminated && wins < 2 && next ? matches.get(next.key) : null,
          eliminationMatchId: eliminated ? matches.get(eliminated.key) : null,
          statusLabel: null,
        };
      });
      const updatedAt = event.officialDataUpdatedAt?.toISOString() ?? null;
      const data = {
        event: {
          eventId,
          name: event.name,
          season: event.seasonYear,
          timeZone: event.timezone,
          startsOn: event.startDate.toISOString().slice(0, 10),
          endsOn: event.endDate.toISOString().slice(0, 10),
        },
        selectionStatus: !items.length
          ? "unknown"
          : selections.some((entry) => entry.teams.length < 3)
            ? "in_progress"
            : "published",
        selectionScheduledAt: null,
        items,
        nextCursor: null,
        freshness: {
          updatedAt,
          state: parsed.success ? "current" : "unavailable",
        },
      };
      return {
        data,
        generatedAt: updatedAt ?? event.startDate.toISOString(),
        dataRevision: digest(canonical(data)),
      };
    },
  };
}
