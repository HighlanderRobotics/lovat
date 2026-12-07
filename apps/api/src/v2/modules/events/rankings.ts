import { z } from "zod";
import type { OperationOutput } from "@lovat/contracts";
import { canonical, digest } from "../../platform/crypto.js";
import type { Database } from "../../platform/database.js";
import { cursorCodec } from "../../platform/http.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";
import type { PreferencesService } from "../preferences/service.js";

type Rankings = OperationOutput<"events.rankings">;
type RankingRow = Rankings["items"][number];
const count = z.number().int().nonnegative();
export const officialSnapshot = z.object({
  labels: z.array(z.string()).max(32),
  extraLabels: z.array(z.string()).max(32),
  rankings: z
    .array(
      z.object({
        teamNumber: z.number().int().positive(),
        rank: z.number().int().positive(),
        matchesPlayed: count,
        record: z
          .object({ wins: count, losses: count, ties: count })
          .nullable(),
        sortOrders: z.array(z.number()).max(32),
        extras: z.array(z.number()).max(32),
      }),
    )
    .max(1000),
});
const modes = z.enum(["official", "average_score", "record"]);

export function eventRankings(
  db: Database,
  preferences: PreferencesService,
  revisionKey: string,
): RouteBinding {
  const cursor = cursorCodec(revisionKey);
  return {
    operationId: "events.rankings",
    authentication: "session",
    queries: ["mode", "limit", "cursor"],
    validator: true,
    async handle(context) {
      const state = session(context);
      preferences.get(state);
      const mode = modes.safeParse(context.query.mode ?? "official");
      const limit = Number(context.query.limit ?? 50);
      if (
        !mode.success ||
        !/^\d{1,3}$/.test(context.query.limit ?? "50") ||
        limit < 1 ||
        limit > 100
      )
        fail(400, "invalid_query");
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
          officialRankings: true,
          rankingsUpdatedAt: true,
          officialDataUpdatedAt: true,
          teams: {
            select: { teamNumber: true, team: { select: { name: true } } },
            take: 1001,
          },
          matches: {
            where: {
              competitionLevel: "QUALIFICATION",
              status: "COMPLETED",
            },
            select: {
              winningAlliance: true,
              alliances: { select: { color: true, score: true } },
              teamSlots: {
                select: {
                  teamNumber: true,
                  alliance: true,
                  disqualified: true,
                  surrogate: true,
                },
              },
            },
            take: mode.data === "official" ? 0 : 1001,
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
      if (event.teams.length > 1000 || (event.matches?.length ?? 0) > 1000)
        fail(503, "projection_too_large");

      const roster = new Map(
        event.teams.map((row) => [row.teamNumber, row.team.name]),
      );
      const official = officialSnapshot.safeParse(event.officialRankings);
      const definition = {
        id: mode.data,
        version: "v1",
        label:
          mode.data === "official"
            ? "Official Rankings"
            : mode.data === "record"
              ? "Qualification Record"
              : "Average Qualification Score",
        population: "event_roster",
        eligibleLevels: ["qualification"] as ["qualification"],
        surrogatePolicy: mode.data === "official" ? "provider" : "exclude",
        disqualificationPolicy:
          mode.data === "official" ? "provider" : "unavailable_if_unresolved",
        scoreKind:
          mode.data === "official"
            ? "official_rank"
            : mode.data === "record"
              ? "win_fraction"
              : "official_alliance_score",
      };
      const teamKey = (team: number) => String(team);
      const participantKey = (team: number) =>
        JSON.stringify([mapping.legacyKey, teamKey(team)]);
      const numbers = [...roster.keys()];
      const [teams, participants] = await Promise.all([
        resourceIds(db, "team", numbers.map(teamKey)),
        resourceIds(db, "participant", numbers.map(participantKey)),
      ]);
      const refs = (team: number) => ({
        participantId: participants.get(participantKey(team))!,
        team: {
          teamId: teams.get(teamKey(team))!,
          teamNumber: team,
          name: roster.get(team)!,
          mediaId: null,
        },
      });
      const updatedAt =
        (mode.data === "official"
          ? event.rankingsUpdatedAt
          : event.officialDataUpdatedAt
        )?.toISOString() ?? null;
      let rows: RankingRow[] = [];
      let status: Rankings["status"];
      if (mode.data === "official") {
        if (!official.success) status = "unavailable";
        else {
          const { rankings, labels, extraLabels } = official.data;
          rows = rankings
            .filter((row) => roster.has(row.teamNumber))
            .sort((a, b) => a.rank - b.rank || a.teamNumber - b.teamNumber)
            .map((row) => {
              const criteria = [
                ...labels.map((label, i) => ({
                  id: "sort-" + i,
                  label,
                  value: row.sortOrders[i] ?? null,
                  unit: null,
                })),
                ...extraLabels.map((label, i) => ({
                  id: "extra-" + i,
                  label,
                  value: row.extras[i] ?? null,
                  unit: null,
                })),
              ];
              return {
                ...refs(row.teamNumber),
                rank: row.rank,
                qualificationMatchesPlayed: row.matchesPlayed,
                rankingPoints:
                  criteria.find((criterion) =>
                    /^(?:total )?(?:ranking points|rp)$/i.test(
                      criterion.label.trim(),
                    ),
                  )?.value ?? null,
                record: row.record,
                criteria,
              };
            });
          status = rows.length
            ? "available"
            : rankings.length
              ? "unavailable"
              : "not_published";
        }
      } else {
        const stats = new Map(
          numbers.map((team) => [
            team,
            {
              wins: 0,
              losses: 0,
              ties: 0,
              included: 0,
              excluded: 0,
              score: 0,
              unresolved: false,
            },
          ]),
        );
        for (const match of event.matches ?? []) {
          const red = match.alliances.find(
            (side) => side.color === "RED",
          )?.score;
          const blue = match.alliances.find(
            (side) => side.color === "BLUE",
          )?.score;
          const seen = new Set<number>();
          for (const slot of match.teamSlots) {
            const row = stats.get(slot.teamNumber);
            if (!row) continue;
            if (seen.has(slot.teamNumber)) {
              row.unresolved = true;
              continue;
            }
            seen.add(slot.teamNumber);
            if (slot.surrogate) {
              row.excluded++;
              continue;
            }
            if (
              !slot.alliance ||
              slot.surrogate === null ||
              slot.disqualified !== false ||
              red == null ||
              blue == null ||
              red < 0 ||
              blue < 0 ||
              (!match.winningAlliance && red !== blue)
            ) {
              row.excluded++;
              row.unresolved = true;
              continue;
            }
            row.included++;
            if (slot.alliance === match.winningAlliance) row.wins++;
            else if (match.winningAlliance) row.losses++;
            else row.ties++;
            row.score += slot.alliance === "RED" ? red : blue;
          }
        }
        const computed = [...stats]
          .map(([team, row]) => ({
            ...refs(team),
            value:
              row.included && !row.unresolved
                ? mode.data === "record"
                  ? (row.wins + 0.5 * row.ties) / row.included
                  : row.score / row.included
                : null,
            unit:
              mode.data === "record"
                ? ("win_fraction" as const)
                : ("points" as const),
            record: { wins: row.wins, losses: row.losses, ties: row.ties },
            includedMatches: row.included,
            excludedMatches: row.excluded,
          }))
          .sort(
            (a, b) =>
              (b.value ?? -Infinity) - (a.value ?? -Infinity) ||
              a.team.teamNumber - b.team.teamNumber,
          );
        let last: number | null = null;
        let rank = 0;
        rows = computed.map((row, index) => {
          if (row.value !== last) rank = index + 1;
          last = row.value;
          return { ...row, rank: row.value === null ? null : rank };
        });
        status = computed.some((row) => row.value !== null)
          ? "available"
          : "insufficient_data";
      }
      const revision = digest(
        canonical({ definition, rows, status, updatedAt }),
      );
      const binding = digest(
        canonical([
          state.identityId,
          state.workspace?.id,
          eventId,
          mode.data,
          limit,
        ]),
      );
      let start = 0;
      if (context.query.cursor) {
        const saved = cursor.decode<{
          binding: string;
          revision: string;
          last: string;
        }>(context.query.cursor);
        if (saved.binding !== binding) fail(400, "invalid_cursor");
        if (saved.revision !== revision) fail(409, "cursor_expired");
        const index = rows.findIndex((row) => row.participantId === saved.last);
        if (index < 0) fail(409, "cursor_expired");
        start = index + 1;
      }
      const items = rows.slice(start, start + limit);
      const last = items.at(-1);
      return {
        data: {
          event: {
            eventId,
            name: event.name,
            season: event.seasonYear,
            timeZone: event.timezone,
            startsOn: event.startDate.toISOString().slice(0, 10),
            endsOn: event.endDate.toISOString().slice(0, 10),
          },
          mode: mode.data,
          status,
          definition,
          items,
          nextCursor:
            last && start + items.length < rows.length
              ? cursor.encode({ binding, revision, last: last.participantId })
              : null,
          freshness: { updatedAt, state: updatedAt ? "current" : "pending" },
        },
        generatedAt: updatedAt ?? event.startDate.toISOString(),
        dataRevision: revision,
      };
    },
  };
}
