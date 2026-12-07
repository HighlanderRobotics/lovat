import type { OperationOutput } from "@lovat/contracts";
import type { Prisma } from "@lovat/db";
import type { Authorizer } from "../../platform/authorization.js";
import { canonical, digest } from "../../platform/crypto.js";
import {
  transaction,
  type Database,
  type Transaction,
} from "../../platform/database.js";
import { cursorCodec } from "../../platform/http.js";
import { resourceIds } from "../../platform/mapping.js";
import { allows } from "../../platform/sources.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";
import type { PreferencesService } from "../preferences/service.js";

type Schedule = OperationOutput<"events.matches">;
type Item = Schedule["items"][number];
type Summary = Extract<Item, { kind: "match" }>["match"];
type Level = Summary["level"];
const levels = ["practice", "qualification", "playoff"] as const;
const fields = {
  key: true,
  teamNumber: true,
  matchNumber: true,
  alliance: true,
  station: true,
  surrogate: true,
  disqualified: true,
  team: { select: { name: true } },
} satisfies Prisma.TeamMatchDataSelect;
const teamSelection = {
  select: { sourceTeamNumber: true, name: true },
} as const;
const bonusKinds = [
  ["energizedAchieved", "energized", "Energized"],
  ["superchargedAchieved", "supercharged", "Supercharged"],
  ["traversalAchieved", "traversal", "Traversal"],
] as const;
export const labelFor = (level: Level, number: number, set: number | null) =>
  level === "qualification"
    ? "Q" + number
    : level === "practice"
      ? "P" + number
      : set
        ? "Set " + set + " · M" + number
        : "M" + number;

export function eventSchedule(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
  revisionKey: string,
  matchKeys?: readonly string[],
  publicMatchTransaction?: Transaction,
  scopedProjection?: {
    tx: Transaction;
    sourceWorkspaceIds: readonly string[];
  },
): RouteBinding {
  const cursor = cursorCodec(revisionKey);
  return {
    operationId: "events.matches",
    authentication: "session",
    validator: true,
    queries: ["level", "teamId", "cursor", "limit"],
    repeatedQueries: { sourceWorkspaceIds: 50 },
    async handle(context) {
      const state = session(context);
      const prefs =
        publicMatchTransaction || scopedProjection
          ? null
          : preferences.get(state);
      const { eventId } = context.params;
      const { teamId, limit: rawLimit } = context.query;
      const level = (context.query.level ?? "qualification") as Level;
      const limit = Number(rawLimit ?? 50);
      const explicit = context.repeatedQuery?.sourceWorkspaceIds;
      if (
        !levels.includes(level) ||
        !/^\d{1,3}$/.test(rawLimit ?? "50") ||
        limit < 1 ||
        limit > 100 ||
        (teamId !== undefined && (!teamId || teamId.length > 128))
      )
        fail(400, "invalid_query");
      const read = async (tx: Transaction) => {
        if (!publicMatchTransaction && !scopedProjection)
          await authorizer.lockCurrent(tx, state);
        const workspace = state.workspace!;
        const mapping = await tx.appResourceMapping.findUnique({
          where: { id: eventId },
        });
        if (mapping?.kind !== "event") fail(404, "resource_not_found");
        const event = await tx.tournament.findUnique({
          where: { key: mapping.legacyKey },
          select: {
            name: true,
            seasonYear: true,
            timezone: true,
            startDate: true,
            endDate: true,
            officialDataUpdatedAt: true,
            teams: {
              select: { teamNumber: true, team: { select: { name: true } } },
              orderBy: { teamNumber: "asc" },
              take: 1001,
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
        if (event.teams.length > 1000) fail(503, "projection_too_large");
        const ref = {
          eventId,
          name: event.name,
          season: event.seasonYear,
          timeZone: event.timezone,
          startsOn: event.startDate.toISOString().slice(0, 10),
          endsOn: event.endDate.toISOString().slice(0, 10),
        };
        const knownTeam = teamId
          ? await tx.appResourceMapping.findUnique({ where: { id: teamId } })
          : null;
        if (teamId && knownTeam?.kind !== "team")
          fail(404, "resource_not_found");
        const number = knownTeam ? Number(knownTeam.legacyKey) : null;
        if (
          number !== null &&
          !scopedProjection &&
          !event.teams.some((row) => row.teamNumber === number)
        )
          fail(422, "team_not_at_event");

        const grants = publicMatchTransaction
          ? []
          : await tx.$queryRaw<{ id: string; team: number; name: string }[]>`
          SELECT w.id, w."legacyTeamNumber" AS team, w.name
          FROM "AppSourceGrant" g JOIN "AppWorkspace" w ON w.id = g."sourceWorkspaceId"
          WHERE g."viewerWorkspaceId" = ${workspace.id} AND g."revokedAt" IS NULL
          ORDER BY w.id LIMIT 1001 FOR SHARE OF g
        `;
        if (grants.length > 1000) fail(503, "projection_too_large");
        const authorized = [
          {
            id: workspace.id,
            team: workspace.teamNumber,
            name: workspace.name,
          },
          ...grants,
        ];
        if (
          explicit?.some((id) => !authorized.some((source) => source.id === id))
        )
          fail(403, "source_scope_denied");
        const sources = scopedProjection
          ? authorized.filter((source) =>
              scopedProjection.sourceWorkspaceIds.includes(source.id),
            )
          : prefs && allows(prefs.tournamentSourceRule, mapping.legacyKey)
            ? authorized.filter((source) =>
                explicit
                  ? explicit.includes(source.id)
                  : allows(prefs.teamSourceRule, source.team),
              )
            : [];
        const sourcesByNumber = new Map(
          sources.map((source) => [source.team, source]),
        );
        const matchSelect = {
          key: true,
          competitionLevel: true,
          setNumber: true,
          matchNumber: true,
          displayOrder: true,
          status: true,
          scheduledTime: true,
          predictedTime: true,
          actualTime: true,
          postResultTime: true,
          winningAlliance: true,
          alliances: {
            select: { score: true, color: true, scoreBreakdown: true },
          },
          teamSlots: { select: fields },
        } satisfies Prisma.MatchSelect;
        const [official, practice, gaps, publishedLevels] = await Promise.all([
          level === "practice"
            ? []
            : tx.match.findMany({
                where: {
                  tournamentKey: mapping.legacyKey,
                  ...(matchKeys
                    ? { key: { in: [...matchKeys] } }
                    : {
                        competitionLevel:
                          level === "qualification"
                            ? "QUALIFICATION"
                            : { not: "QUALIFICATION" },
                      }),
                },
                select: matchSelect,
                orderBy: [
                  { displayOrder: "asc" },
                  { competitionLevel: "asc" },
                  { setNumber: "asc" },
                  { matchNumber: "asc" },
                  { key: "asc" },
                ],
                take: 1001,
              }),
          level === "practice"
            ? tx.teamMatchData.findMany({
                where: {
                  tournamentKey: mapping.legacyKey,
                  matchType: "PRACTICE",
                  practiceScheduled: true,
                },
                select: fields,
                orderBy: [{ matchNumber: "asc" }, { key: "asc" }],
                take: 6001,
              })
            : [],
          level === "practice" || teamId || matchKeys
            ? []
            : tx.tournamentGap.findMany({
                where: { tournamentKey: mapping.legacyKey },
                orderBy: [{ startTime: "asc" }, { beforeMatchKey: "asc" }],
                take: 1001,
              }),
          tx.match.groupBy({
            by: ["competitionLevel"],
            where: { tournamentKey: mapping.legacyKey },
          }),
        ]);
        if (
          official.length > 1000 ||
          practice.length > 6000 ||
          gaps.length > 1000
        )
          fail(503, "projection_too_large");
        const practiceMatches = new Map<number, typeof practice>();
        for (const slot of practice) {
          const group = practiceMatches.get(slot.matchNumber) ?? [];
          group.push(slot);
          practiceMatches.set(slot.matchNumber, group);
        }
        const schedule =
          level === "practice"
            ? [...practiceMatches].map(([matchNumber, teamSlots]) => ({
                key: mapping.legacyKey + "_pm" + matchNumber,
                competitionLevel: null,
                matchNumber,
                teamSlots,
                setNumber: null,
                displayOrder: null,
                status: "SCHEDULED" as const,
                scheduledTime: null,
                predictedTime: null,
                actualTime: null,
                postResultTime: null,
                winningAlliance: null,
                alliances: [],
              }))
            : official;
        const selected = schedule
          .map((match, index) => ({
            match,
            order: match.displayOrder ?? index + 1,
          }))
          .filter(
            ({ match }) =>
              number === null ||
              match.teamSlots.some((slot) => slot.teamNumber === number),
          );
        const slotKeys = selected.flatMap(({ match }) =>
          match.teamSlots.map((slot) => slot.key),
        );
        const reportWhere = {
          training: false,
          teamMatchKey: { in: slotKeys },
          scouter: {
            sourceTeamNumber: { in: sources.map((source) => source.team) },
          },
        };
        const [legacy, game] =
          sources.length && slotKeys.length
            ? await Promise.all([
                tx.scoutReport.findMany({
                  where: reportWhere,
                  take: 5001,
                  select: {
                    uuid: true,
                    teamMatchKey: true,
                    startTime: true,
                    submittedAt: true,
                    scouter: teamSelection,
                    inProgress: { select: { submittedAt: true } },
                  },
                }),
                tx.gameReport.findMany({
                  where: reportWhere,
                  take: 5001,
                  select: {
                    uuid: true,
                    teamMatchKey: true,
                    startTime: true,
                    createdAt: true,
                    scouter: teamSelection,
                  },
                }),
              ])
            : ([[], []] as const);
        if (legacy.length + game.length > 5000)
          fail(503, "projection_too_large");
        const reports = [
          ...legacy.map((row) => ({
            ...row,
            submitted: row.submittedAt ?? row.inProgress?.submittedAt ?? null,
            reportKey: JSON.stringify(["legacy", row.uuid]),
          })),
          ...game.map((row) => ({
            ...row,
            submitted: row.createdAt,
            reportKey: JSON.stringify(["game", row.uuid]),
          })),
        ];
        const reportBySlot = new Map<string, (typeof reports)[number][]>();
        let date = event.officialDataUpdatedAt ?? event.startDate;
        for (const report of reports) {
          const rows = reportBySlot.get(report.teamMatchKey) ?? [];
          rows.push(report);
          reportBySlot.set(report.teamMatchKey, rows);
          if (report.submitted && report.submitted > date)
            date = report.submitted;
        }
        const teamKeys = [
          ...new Set(
            selected.flatMap(({ match }) =>
              match.teamSlots.map((slot) => String(slot.teamNumber)),
            ),
          ),
        ];
        const participantKey = (n: string) =>
          JSON.stringify([mapping.legacyKey, n]);
        const ownReportKeys = reports
          .filter(
            (row) =>
              row.submitted &&
              row.scouter.sourceTeamNumber === workspace.teamNumber,
          )
          .map((row) => row.reportKey);
        const [matches, teams, participants, reportIds] = await Promise.all([
          resourceIds(
            tx,
            "match",
            selected.map(({ match }) => match.key),
          ),
          resourceIds(tx, "team", teamKeys),
          resourceIds(tx, "participant", teamKeys.map(participantKey)),
          resourceIds(tx, "report", ownReportKeys),
        ]);
        const built: Item[] = [];
        const order = new Map<string, number>();
        for (const { match, order: displayOrder } of selected) {
          order.set(match.key, displayOrder);
          const matchLevel: Level =
            match.competitionLevel === null
              ? "practice"
              : match.competitionLevel === "QUALIFICATION"
                ? "qualification"
                : "playoff";
          function alliance(
            color: "RED" | "BLUE",
          ): Summary["alliances"]["red"] {
            const stations = [1, 2, 3].map((station) => {
              const slot = match.teamSlots.find(
                (slot) => slot.station === station && slot.alliance === color,
              );
              const rows = slot ? (reportBySlot.get(slot.key) ?? []) : [];
              const own = rows.filter(
                (row) => row.scouter.sourceTeamNumber === workspace.teamNumber,
              );
              const newest = own
                .filter((row) => row.submitted !== null)
                .sort(
                  (a, b) =>
                    b.submitted!.getTime() - a.submitted!.getTime() ||
                    b.uuid.localeCompare(a.uuid),
                )[0];
              const source = newest
                ? sourcesByNumber.get(newest.scouter.sourceTeamNumber)
                : undefined;
              const displayReport =
                newest && source
                  ? {
                      reportId: reportIds.get(newest.reportKey)!,
                      attribution: {
                        sourceWorkspace: {
                          workspaceId: source.id,
                          displayName: source.name,
                          teamNumber: source.team,
                        },
                        scouter: {
                          displayName: newest.scouter.name ?? "Scouter",
                          attributionKind: newest.scouter.name
                            ? ("named" as const)
                            : ("unknown" as const),
                        },
                        observedAt: newest.startTime.toISOString(),
                        submittedAt: newest.submitted!.toISOString(),
                      },
                    }
                  : null;
              const n = slot ? String(slot.teamNumber) : "";
              return {
                station,
                participant: slot
                  ? {
                      participantId: participants.get(participantKey(n))!,
                      team: {
                        teamId: teams.get(n)!,
                        teamNumber: slot.teamNumber,
                        name: slot.team.name,
                        mediaId: null,
                      },
                      robotBuildId: null,
                      surrogate: slot.surrogate === true,
                      disqualified: slot.disqualified === true,
                    }
                  : null,
                coverage: {
                  ownReportCount: own.length,
                  sharedReportCount: rows.length - own.length,
                  displayReport,
                },
              };
            });
            const official = match.alliances.find(
              (side) => side.color === color,
            );
            const breakdown = official?.scoreBreakdown;
            const stats =
              breakdown &&
              typeof breakdown === "object" &&
              !Array.isArray(breakdown)
                ? breakdown
                : null;
            return {
              stations,
              result: {
                score:
                  official?.score != null && official.score >= 0
                    ? official.score
                    : null,
                rankingPoints:
                  matchLevel === "qualification" && ref.season === 2026
                    ? {
                        total: null,
                        definitionVersion: "2026:v1",
                        components: bonusKinds.map(([field, id, label]) => {
                          const awarded = stats?.[field];
                          return {
                            id,
                            label,
                            points:
                              typeof awarded === "boolean"
                                ? Number(awarded)
                                : null,
                            achieved:
                              typeof awarded === "boolean" ? awarded : null,
                          };
                        }),
                      }
                    : null,
              },
            };
          }
          const red = alliance("RED"),
            blue = alliance("BLUE");
          const slots = [...red.stations, ...blue.stations];
          const expectedParticipantCount = slots.filter(
            (slot) => slot.participant,
          ).length;
          const coveredParticipantCount = slots.filter(
            (slot) =>
              slot.participant &&
              slot.coverage.ownReportCount + slot.coverage.sharedReportCount >
                0,
          ).length;
          const bothScores =
            red.result.score !== null && blue.result.score !== null;
          const summary: Omit<Summary, "revision"> = {
            matchId: matches.get(match.key)!,
            eventId,
            label: labelFor(matchLevel, match.matchNumber, match.setNumber),
            displayOrder,
            level: matchLevel,
            setNumber: match.setNumber,
            matchNumber: match.matchNumber,
            status:
              match.status === "CANCELED"
                ? "cancelled"
                : match.status === "COMPLETED"
                  ? bothScores
                    ? "completed"
                    : "awaiting_result"
                  : match.status === "IN_PROGRESS"
                    ? "in_progress"
                    : "scheduled",
            scheduledAt: match.scheduledTime?.toISOString() ?? null,
            predictedStartAt: match.predictedTime?.toISOString() ?? null,
            actualStartAt: match.actualTime?.toISOString() ?? null,
            alliances: { red, blue },
            resultStatus: bothScores
              ? match.status === "COMPLETED"
                ? "final"
                : "provisional"
              : "unpublished",
            winningAlliance:
              !bothScores || match.status !== "COMPLETED"
                ? null
                : match.winningAlliance === "RED"
                  ? "red"
                  : match.winningAlliance === "BLUE"
                    ? "blue"
                    : red.result.score === blue.result.score
                      ? "tie"
                      : null,
            prediction: null,
            coverage: {
              ownReportCount: slots.reduce(
                (sum, slot) => sum + slot.coverage.ownReportCount,
                0,
              ),
              sharedReportCount: slots.reduce(
                (sum, slot) => sum + slot.coverage.sharedReportCount,
                0,
              ),
              coveredParticipantCount,
              expectedParticipantCount,
              state: !coveredParticipantCount
                ? "none"
                : coveredParticipantCount === expectedParticipantCount
                  ? "complete"
                  : "partial",
            },
          };
          built.push({
            kind: "match",
            match: { ...summary, revision: digest(canonical(summary)) },
          });
        }
        for (const gap of gaps) {
          const before = order.get(gap.beforeMatchKey);
          const after = order.get(gap.afterMatchKey);
          if (before === undefined || after === undefined) continue;
          built.push({
            kind: "gap",
            id: digest(canonical([gap.afterMatchKey, gap.beforeMatchKey])),
            displayOrder: before,
            label: "Schedule break",
            startsAt: gap.startTime.toISOString(),
            endsAt: gap.endTime.toISOString(),
            afterMatchId: matches.get(gap.afterMatchKey) ?? null,
            beforeMatchId: matches.get(gap.beforeMatchKey) ?? null,
            evidence: "inferred",
          });
        }
        const orderOf = (item: Item) =>
          item.kind === "match" ? item.match.displayOrder : item.displayOrder;
        const itemId = (item: Item) =>
          item.kind === "match" ? item.match.matchId : item.id;
        built.sort(
          (a, b) =>
            orderOf(a) - orderOf(b) ||
            a.kind.localeCompare(b.kind) ||
            itemId(a).localeCompare(itemId(b)),
        );
        const hasPractice =
          level === "practice"
            ? practice.length > 0
            : Boolean(
                await tx.teamMatchData.findFirst({
                  where: {
                    tournamentKey: mapping.legacyKey,
                    matchType: "PRACTICE",
                    practiceScheduled: true,
                  },
                  select: { key: true },
                }),
              );
        const supported = new Set<Level>(
          publishedLevels.map((row) =>
            row.competitionLevel === "QUALIFICATION"
              ? "qualification"
              : "playoff",
          ),
        );
        if (hasPractice) supported.add("practice");
        const rosterRevision = digest(
          canonical({ event: ref, roster: event.teams }),
        );
        const scheduleStatus: Schedule["scheduleStatus"] = !supported.size
          ? "not_published"
          : schedule.some(
                (match) =>
                  match.teamSlots.filter(
                    (slot) => slot.alliance && slot.station,
                  ).length < 6,
              )
            ? "partial"
            : "published";
        const freshness = {
          updatedAt: event.officialDataUpdatedAt?.toISOString() ?? null,
          state: event.officialDataUpdatedAt ? "current" : "pending",
        };
        const revision = digest(
          canonical([
            ref,
            built,
            scheduleStatus,
            rosterRevision,
            freshness,
            sources.map((source) => source.id).sort(),
          ]),
        );
        const scope = digest(
          canonical([
            state.identityId,
            workspace.id,
            eventId,
            level,
            teamId ?? null,
            explicit?.slice().sort() ?? null,
            limit,
          ]),
        );
        let start = 0;
        if (context.query.cursor) {
          const saved = cursor.decode<{
            scope: string;
            revision: string;
            last: string;
          }>(context.query.cursor);
          if (saved.scope !== scope) fail(400, "invalid_cursor");
          if (saved.revision !== revision) fail(409, "cursor_expired");
          const index = built.findIndex((item) => itemId(item) === saved.last);
          if (index < 0) fail(409, "cursor_expired");
          start = index + 1;
        }
        const items = scopedProjection
          ? built
          : built.slice(start, start + limit);
        const last = items.at(-1);
        return {
          data: {
            event: ref,
            scheduleStatus,
            items,
            filterOptions: {
              teamDirectoryEventId: eventId,
              rosterRevision,
              levels: levels.filter((value) => supported.has(value)),
            },
            freshness,
            nextCursor:
              !scopedProjection && last && start + items.length < built.length
                ? cursor.encode({ scope, revision, last: itemId(last) })
                : null,
          },
          generatedAt: date.toISOString(),
          dataRevision: revision,
        };
      };
      const existingTransaction =
        publicMatchTransaction ?? scopedProjection?.tx;
      return existingTransaction
        ? read(existingTransaction)
        : transaction(db, read);
    },
  };
}
