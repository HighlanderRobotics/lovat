import type { OperationOutput } from "@lovat/contracts";
import type { Authorizer } from "../../platform/authorization.js";
import { canonical, digest } from "../../platform/crypto.js";
import {
  transaction,
  type Database,
  type Transaction,
} from "../../platform/database.js";
import { cursorCodec } from "../../platform/http.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";
import type { PreferencesService } from "../preferences/service.js";
import { loadShiftPlan, stations, type ShiftState } from "./shift-plan.js";

const grace = 10 * 60 * 1000;
const policy = "final-result-10m:v1";
type Coverage = OperationOutput<"scouting.coverage">;
type Match = Coverage["groups"][number]["matches"][number];
type Assignment = Match["slots"][number]["assignments"][number];
type Scouter = OperationOutput<"scouting.scouters">["items"][number];
const statuses = {
  SCHEDULED: "scheduled",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  CANCELED: "cancelled",
} as const;
const normalized = (name: string) => name.normalize("NFKC").toLowerCase();

async function coverageOf(tx: Transaction, plan: ShiftState) {
  const where = {
    training: false,
    scouter: { sourceTeamNumber: plan.teamNumber },
    teamMatchData: { tournamentKey: plan.tournamentKey },
  };
  const [legacy, game, people] = await Promise.all([
    tx.scoutReport.groupBy({
      by: ["teamMatchKey", "scouterUuid"],
      where,
      _count: { _all: true },
      _max: { submittedAt: true },
      orderBy: [{ teamMatchKey: "asc" }, { scouterUuid: "asc" }],
      take: 5001,
    }),
    tx.gameReport.groupBy({
      by: ["teamMatchKey", "scouterUuid"],
      where,
      _count: { _all: true },
      _max: { createdAt: true },
      orderBy: [{ teamMatchKey: "asc" }, { scouterUuid: "asc" }],
      take: 5001,
    }),
    tx.scouter.findMany({
      where: { sourceTeamNumber: plan.teamNumber },
      select: { uuid: true, name: true, archived: true },
      take: 1001,
    }),
  ]);
  if (legacy.length + game.length > 5000 || people.length > 1000)
    fail(503, "projection_too_large");
  const clock = Date.now();
  let checkpoint = new Date(plan.generatedAt).getTime();
  const reportsBySlot = new Map<string, Map<string, number>>();
  const counters = new Map(
    people.map((row) => [
      row.uuid,
      {
        scouterId: row.uuid,
        displayName: row.name ?? "Scouter",
        archived: row.archived,
        reportCount: 0,
        assignedCount: 0,
        completedCount: 0,
        missedCount: 0,
        unknownCount: 0,
      },
    ]),
  );
  const records = [
    ...legacy.map((row) => ({
      slot: row.teamMatchKey,
      scout: row.scouterUuid,
      count: row._count._all,
      time: row._max.submittedAt,
    })),
    ...game.map((row) => ({
      slot: row.teamMatchKey,
      scout: row.scouterUuid,
      count: row._count._all,
      time: row._max.createdAt,
    })),
  ];
  for (const row of records) {
    const reports = reportsBySlot.get(row.slot) ?? new Map<string, number>();
    reports.set(row.scout, (reports.get(row.scout) ?? 0) + row.count);
    reportsBySlot.set(row.slot, reports);
    const person = counters.get(row.scout);
    if (person) person.reportCount += row.count;
    if (row.time) checkpoint = Math.max(checkpoint, row.time.getTime());
  }
  const numbers = [
    ...new Set(
      plan.schedule.flatMap((match) =>
        match.slots.map((slot) => slot.teamNumber),
      ),
    ),
  ].map(String);
  const participantKey = (n: string) => JSON.stringify([plan.tournamentKey, n]);
  const [teams, participants] = await Promise.all([
    resourceIds(tx, "team", numbers),
    resourceIds(tx, "participant", numbers.map(participantKey)),
  ]);
  const matches = plan.schedule.map((match) => {
    const ordinal = match.ordinal;
    const shift =
      ordinal === null
        ? undefined
        : plan.stored.find(
            (row) =>
              row.startMatchOrdinalNumber <= ordinal &&
              row.endMatchOrdinalNumber >= ordinal,
          );
    const draft = shift
      ? plan.items.find((row) => row.shiftId === shift.uuid)
      : undefined;
    const finalized =
      match.status === "COMPLETED" ? match.postResultTime : null;
    if (finalized) {
      checkpoint = Math.max(checkpoint, finalized.getTime());
      if (clock >= finalized.getTime() + grace)
        checkpoint = Math.max(checkpoint, finalized.getTime() + grace);
    }
    const slots = stations.map((station, index) => {
      const slot = match.slots.find(
        (row) =>
          row.station === (index % 3) + 1 &&
          row.alliance === (index < 3 ? "RED" : "BLUE"),
      );
      const n = slot ? String(slot.teamNumber) : "";
      const participant = slot
        ? {
            participantId: participants.get(participantKey(n))!,
            team: {
              teamId: teams.get(n)!,
              teamNumber: slot.teamNumber,
              name: slot.robotBuild?.displayName ?? slot.team.name,
              mediaId: null,
            },
            robotBuildId: slot.robotBuild?.id ?? null,
            surrogate: slot.surrogate === true,
            disqualified: slot.disqualified === true,
          }
        : null;
      const reports = slot ? reportsBySlot.get(slot.key) : undefined;
      const assignments = (draft?.slots[station] ?? []).map(
        (id): Assignment => {
          const person = counters.get(id);
          const state: Assignment["state"] = reports?.has(id)
            ? "complete"
            : !person ||
                !participant ||
                match.status === "CANCELED" ||
                (match.status === "COMPLETED" && !finalized)
              ? "unknown"
              : finalized && clock >= finalized.getTime() + grace
                ? "missed"
                : "pending";
          if (person) {
            person.assignedCount++;
            if (state === "complete") person.completedCount++;
            if (state === "missed") person.missedCount++;
            if (state === "unknown") person.unknownCount++;
          }
          return {
            scouterId: id,
            displayName: person?.displayName ?? "Scouter",
            state,
          };
        },
      );
      const reportCount = reports
        ? [...reports.values()].reduce((sum, count) => sum + count, 0)
        : 0;
      const completedAssignmentCount = assignments.filter(
        (row) => row.state === "complete",
      ).length;
      let state: Match["slots"][number]["state"] = "pending";
      if (!participant) state = "unknown";
      else if (!assignments.length) state = "unassigned";
      else if (completedAssignmentCount === assignments.length)
        state = "complete";
      else if (completedAssignmentCount) state = "partial";
      else if (assignments.every((row) => row.state === "missed"))
        state = "missed";
      else if (assignments.some((row) => row.state === "unknown"))
        state = "unknown";
      return {
        station,
        participant,
        assignments,
        reportCount,
        coveredByAny: reportCount > 0,
        completedAssignmentCount,
        state,
      };
    });
    return {
      shiftId: shift?.uuid ?? null,
      label: shift?.label ?? (shift ? "Shift" : "Unassigned"),
      level: match.level,
      value: {
        matchId: match.id,
        label:
          (match.level === "quals"
            ? "Q"
            : match.level === "finals"
              ? "F"
              : "E") + match.matchNumber,
        status: statuses[match.status],
        slots,
      } satisfies Match,
    };
  });
  const scouters: Scouter[] = [...counters.values()]
    .filter(
      (row) => !row.archived || row.assignedCount > 0 || row.reportCount > 0,
    )
    .map((row) => ({
      ...row,
      missedCount: row.unknownCount > 0 ? null : row.missedCount,
    }))
    .sort(
      (a, b) =>
        normalized(a.displayName).localeCompare(normalized(b.displayName)) ||
        a.scouterId.localeCompare(b.scouterId),
    );
  return {
    matches,
    scouters,
    asOf: new Date(checkpoint).toISOString(),
    reportRevision: digest(canonical(records)),
  };
}

export function scoutingCoverageRoutes(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
  key: string,
): RouteBinding[] {
  const cursors = cursorCodec(key);
  function paginate<T extends { id: string }>(
    rows: readonly T[],
    limit: number,
    cursor: string | undefined,
    revision: string,
    scope: string,
  ) {
    let start = 0;
    if (cursor) {
      const saved = cursors.decode<{
        scope: string;
        revision: string;
        last: string;
      }>(cursor);
      if (saved.scope !== scope) fail(400, "invalid_cursor");
      if (saved.revision !== revision) fail(409, "cursor_expired");
      const index = rows.findIndex((row) => row.id === saved.last);
      if (index < 0) fail(409, "cursor_expired");
      start = index + 1;
    }
    const items = rows.slice(start, start + limit);
    const last = items.at(-1);
    return {
      items,
      nextCursor:
        last && start + items.length < rows.length
          ? cursors.encode({ scope, revision, last: last.id })
          : null,
    };
  }
  const level = new Set(["quals", "elims", "finals"]);
  return [
    {
      operationId: "scouting.coverage",
      authentication: "session",
      validator: true,
      queries: ["competitionLevel", "shiftId", "cursor", "limit"],
      async handle(context) {
        const state = session(context);
        preferences.get(state);
        const {
          competitionLevel,
          shiftId,
          cursor,
          limit: rawLimit,
        } = context.query;
        const limit = Number(rawLimit ?? 50);
        if (!/^\d{1,2}$/.test(rawLimit ?? "50") || limit < 1 || limit > 50)
          fail(400, "invalid_query");
        if (competitionLevel && !level.has(competitionLevel))
          fail(422, "incompatible_filter");
        return transaction(db, async (tx) => {
          await authorizer.lockCurrent(tx, state);
          const plan = await loadShiftPlan(
            tx,
            context.params.eventId,
            state.workspace!.teamNumber,
          );
          const requested = shiftId
            ? plan.items.find((item) => item.shiftId === shiftId)
            : undefined;
          if (
            shiftId &&
            (!requested ||
              (competitionLevel &&
                requested.competitionLevel !== competitionLevel))
          )
            fail(422, "incompatible_filter");
          const view = await coverageOf(tx, plan);
          const selected = view.matches.filter(
            (row) =>
              (!competitionLevel || row.level === competitionLevel) &&
              (!shiftId || row.shiftId === shiftId),
          );
          const slots = selected.flatMap(({ value }) => value.slots);
          const assignments = slots.flatMap((slot) => slot.assignments);
          const summary = {
            eligibleTargets: slots.filter((slot) => slot.participant).length,
            assignedTargets: slots.filter(
              (slot) => slot.participant && slot.assignments.length,
            ).length,
            coveredTargets: slots.filter(
              (slot) => slot.participant && slot.coveredByAny,
            ).length,
            assignmentCount: assignments.length,
            completedAssignments: assignments.filter(
              (row) => row.state === "complete",
            ).length,
            missedAssignments: assignments.filter(
              (row) => row.state === "missed",
            ).length,
            unknownAssignments: assignments.filter(
              (row) => row.state === "unknown",
            ).length,
          };
          const scope = digest(
            canonical([
              state.identityId,
              state.workspace!.id,
              plan.eventId,
              competitionLevel ?? null,
              shiftId ?? null,
              limit,
            ]),
          );
          const revision = digest(
            canonical([
              plan.scheduleRevision,
              plan.revision,
              view.reportRevision,
              view.asOf,
              selected,
            ]),
          );
          const { items, nextCursor } = paginate(
            selected.map((row) => ({ ...row, id: row.value.matchId })),
            limit,
            cursor,
            revision,
            scope,
          );
          const groups: Coverage["groups"] = [];
          for (const row of items) {
            const last = groups.at(-1);
            if (last && last.shiftId === row.shiftId)
              last.matches.push(row.value);
            else
              groups.push({
                shiftId: row.shiftId,
                label: row.label,
                matches: [row.value],
              });
          }
          return {
            data: {
              eventId: plan.eventId,
              scheduleRevision: plan.scheduleRevision,
              shiftRevision: plan.revision,
              reportRevision: view.reportRevision,
              asOf: view.asOf,
              gracePolicyVersion: policy,
              summary,
              groups,
              nextCursor,
            },
            generatedAt: view.asOf,
            dataRevision: revision,
          };
        });
      },
    },
    {
      operationId: "scouting.scouters",
      authentication: "session",
      validator: true,
      queries: ["q", "cursor", "limit"],
      async handle(context) {
        const state = session(context);
        preferences.get(state);
        const q = normalized((context.query.q ?? "").trim());
        const limit = Number(context.query.limit ?? 50);
        if (
          [...q].length > 120 ||
          !/^\d{1,3}$/.test(context.query.limit ?? "50") ||
          limit < 1 ||
          limit > 100
        )
          fail(400, "invalid_query");
        return transaction(db, async (tx) => {
          await authorizer.lockCurrent(tx, state);
          const plan = await loadShiftPlan(
            tx,
            context.params.eventId,
            state.workspace!.teamNumber,
          );
          const view = await coverageOf(tx, plan);
          const revision = digest(
            canonical([
              plan.scheduleRevision,
              plan.revision,
              view.reportRevision,
              view.asOf,
              view.scouters,
            ]),
          );
          const scope = digest(
            canonical([
              state.identityId,
              state.workspace!.id,
              plan.eventId,
              q,
              limit,
            ]),
          );
          const { items, nextCursor } = paginate(
            view.scouters
              .filter((person) => normalized(person.displayName).includes(q))
              .map((person) => ({ id: person.scouterId, person })),
            limit,
            context.query.cursor,
            revision,
            scope,
          );
          return {
            data: {
              items: items.map(({ person }) => person),
              asOf: view.asOf,
              coverageRevision: revision,
              nextCursor,
            },
            generatedAt: view.asOf,
            dataRevision: revision,
          };
        });
      },
    },
  ];
}
