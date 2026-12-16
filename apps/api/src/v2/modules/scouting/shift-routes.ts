import { operations, type OperationInput } from "@lovat/contracts";
import { Value } from "@sinclair/typebox/value";
import { stationFields } from "../../../services/collection.js";
import type { Authorizer } from "../../platform/authorization.js";
import { canonical } from "../../platform/crypto.js";
import {
  receipt,
  transaction,
  type Database,
  type Transaction,
} from "../../platform/database.js";
import { etag, representation } from "../../platform/http.js";
import { requireAdmin } from "../../platform/policy.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";
import type { PreferencesService } from "../preferences/service.js";
import {
  canonicalPlan,
  keepProtected,
  loadShiftPlan,
  planRanges,
  stations,
  type ShiftState,
} from "./shift-plan.js";

async function eligible(
  tx: Transaction,
  state: ShiftState,
  rows: ReturnType<typeof planRanges>,
  selected?: string[],
) {
  const roster = await tx.scouter.findMany({
    where: { sourceTeamNumber: state.teamNumber, archived: false },
    select: { uuid: true },
    orderBy: { uuid: "asc" },
    take: 1001,
  });
  if (roster.length > 1000) fail(503, "projection_too_large");
  const active = new Set(roster.map((scout) => scout.uuid));
  for (const row of rows) {
    const prior = state.stored.find(
      (before) =>
        before.uuid === row.shift.shiftId &&
        before.startMatchOrdinalNumber === row.start &&
        before.endMatchOrdinalNumber === row.end,
    );
    for (const [index, station] of stations.entries()) {
      for (const id of row.shift.slots[station]) {
        if (
          !active.has(id) &&
          !prior?.[stationFields[index]!].some((scout) => scout.uuid === id)
        )
          fail(422, "ineligible_scouter");
      }
    }
  }
  if (
    selected &&
    (new Set(selected).size !== selected.length ||
      selected.some((id) => !active.has(id)))
  )
    fail(422, "ineligible_scouter");
  return [...(selected ?? active)].sort();
}

export function scoutingShiftRoutes(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
): RouteBinding[] {
  return [
    {
      operationId: "scouting.shifts.get",
      authentication: "session",
      validator: true,
      async handle(context) {
        const state = session(context);
        preferences.get(state);
        return transaction(db, async (tx) => {
          await authorizer.lockCurrent(tx, state);
          return canonicalPlan(
            await loadShiftPlan(
              tx,
              context.params.eventId,
              state.workspace!.teamNumber,
            ),
          );
        });
      },
    },
    {
      operationId: "scouting.shifts.preview",
      authentication: "session",
      maxBodyBytes: 131072,
      async handle(context) {
        const state = session(context);
        preferences.get(state);
        requireAdmin(state.role);
        const input =
          context.input as OperationInput<"scouting.shifts.preview">;
        return transaction(db, async (tx) => {
          await authorizer.lockCurrent(tx, state);
          const plan = await loadShiftPlan(
            tx,
            context.params.eventId,
            state.workspace!.teamNumber,
          );
          if (input.scheduleRevision !== plan.scheduleRevision)
            fail(409, "schedule_changed");
          if (input.baseRevision !== plan.revision)
            fail(409, "revision_conflict");
          const rows = planRanges(plan, input.shifts);
          keepProtected(plan, rows);
          const people = await eligible(
            tx,
            plan,
            rows,
            input.eligibleScouterIds,
          );
          const load = new Map<string, number>();
          const increment = (scouter: string, count: number) =>
            load.set(scouter, (load.get(scouter) ?? 0) + count);
          for (const row of rows)
            for (const station of stations)
              row.shift.slots[station].forEach((scouter) =>
                increment(scouter, row.end - row.start + 1),
              );
          let unassignedCount = 0;
          const warnings = new Set<string>();
          for (const row of rows) {
            const occupied = new Set(
              stations.flatMap((station) => row.shift.slots[station]),
            );
            const protectedRange = plan.schedule.some(
              (match) =>
                match.locked &&
                match.ordinal !== null &&
                match.ordinal >= row.start &&
                match.ordinal <= row.end,
            );
            for (const station of stations) {
              if (row.shift.slots[station].length) continue;
              if (protectedRange) {
                warnings.add(
                  "Completed or started assignment ranges were preserved.",
                );
                unassignedCount++;
                continue;
              }
              const candidate = people
                .filter((person) => !occupied.has(person))
                .sort(
                  (a, b) =>
                    (load.get(a) ?? 0) - (load.get(b) ?? 0) ||
                    a.localeCompare(b),
                )[0];
              if (candidate) {
                row.shift.slots[station] = [candidate];
                occupied.add(candidate);
                increment(candidate, row.end - row.start + 1);
              } else unassignedCount++;
            }
          }
          return {
            data: {
              scheduleRevision: plan.scheduleRevision,
              baseRevision: plan.revision,
              proposedShifts: rows.map((row) => row.shift),
              unassignedCount,
              warnings: [...warnings],
            },
            generatedAt: plan.generatedAt,
          };
        });
      },
    },
    {
      operationId: "scouting.shifts.replace",
      authentication: "session",
      validator: true,
      maxBodyBytes: 131072,
      async handle(context) {
        const state = session(context);
        preferences.get(state);
        requireAdmin(state.role);
        const input =
          context.input as OperationInput<"scouting.shifts.replace">;
        const tag = context.request.headers.get("if-match");
        if (!tag) fail(428, "precondition_required");
        if (!/^"[A-Za-z0-9_-]{43}"$/.test(tag)) fail(400, "invalid_validator");
        const workspace = state.workspace!;
        const eventId = context.params.eventId;
        return transaction(db, async (tx) => {
          await authorizer.lockCurrent(tx, state);
          // The compatibility writer and Collection use this team's legacy
          // schedule. Share the writer lock with the existing v1 endpoints.
          await tx.$queryRaw`SELECT "number" FROM "RegisteredTeam" WHERE "number" = ${workspace.teamNumber} FOR UPDATE`;
          const event = await tx.appResourceMapping.findUnique({
            where: { id: eventId },
          });
          if (event?.kind !== "event") fail(404, "resource_not_found");
          // The report insert's foreign key locks the target slot. Lock the
          // current targets before deciding which assignments are protected.
          const matches = await tx.$queryRaw<{ key: string }[]>`
            SELECT key FROM "Match" WHERE "tournamentKey" = ${event.legacyKey}
            ORDER BY key LIMIT 1001 FOR SHARE
          `;
          const slots = await tx.$queryRaw<{ key: string }[]>`
            SELECT key FROM "TeamMatchData"
            WHERE "tournamentKey" = ${event.legacyKey} AND "matchType" <> 'PRACTICE'
            ORDER BY key LIMIT 6001 FOR UPDATE
          `;
          if (matches.length > 1000 || slots.length > 6000)
            fail(503, "projection_too_large");
          const plan = await loadShiftPlan(tx, eventId, workspace.teamNumber);
          const entry = await receipt(
            tx,
            {
              principalId: state.identityId,
              workspaceId: workspace.id,
              operationId: "scouting.shifts.replace",
              key: context.key,
            },
            { eventId, ...input, tag },
          );
          if (entry.previous) {
            const data = entry.previous.result;
            if (
              !Value.Check(operations["scouting.shifts.replace"].output, data)
            )
              fail(503, "projection_unavailable");
            return {
              data,
              generatedAt: plan.generatedAt,
              dataRevision: data.revision,
              replayed: true,
            };
          }
          if (input.scheduleRevision !== plan.scheduleRevision)
            fail(409, "schedule_changed");
          const current = canonicalPlan(plan);
          if (
            tag !==
            etag(
              representation(
                current.data,
                current.generatedAt,
                current.dataRevision,
              ),
            )
          )
            fail(412, "revision_conflict");
          const rows = planRanges(plan, input.shifts);
          keepProtected(plan, rows);
          await eligible(tx, plan, rows);
          const desired = rows.map((row) => row.shift);
          if (canonical(desired) === canonical(plan.items)) {
            await entry.save(current.data);
            return current;
          }
          const selectedIds = rows.map((row) => row.shift.shiftId);
          if (
            await tx.scouterScheduleShift.count({
              where: {
                uuid: { in: selectedIds },
                OR: [
                  { sourceTeamNumber: { not: workspace.teamNumber } },
                  { tournamentKey: { not: plan.tournamentKey } },
                ],
              },
            })
          )
            fail(409, "shift_identity_conflict");
          await tx.scouterScheduleShift.deleteMany({
            where: {
              tournamentKey: plan.tournamentKey,
              sourceTeamNumber: workspace.teamNumber,
            },
          });
          for (const row of rows) {
            await tx.scouterScheduleShift.create({
              data: {
                uuid: row.shift.shiftId,
                label: row.shift.label ?? null,
                sourceTeamNumber: workspace.teamNumber,
                tournamentKey: plan.tournamentKey,
                startMatchOrdinalNumber: row.start,
                endMatchOrdinalNumber: row.end,
                ...Object.fromEntries(
                  stations.map((station, index) => [
                    stationFields[index],
                    {
                      connect: row.shift.slots[station].map((uuid) => ({
                        uuid,
                      })),
                    },
                  ]),
                ),
              },
            });
          }
          const updated = canonicalPlan(
            await loadShiftPlan(tx, eventId, workspace.teamNumber),
          );
          if (updated.data.scheduleRevision !== plan.scheduleRevision)
            fail(409, "schedule_changed");
          const audit = {
            actorId: state.identityId,
            workspaceId: workspace.id,
            operationId: "scouting.shifts.replace",
            resourceId: eventId,
          };
          const revision =
            1 +
            (await tx.appAudit.count({
              where: {
                workspaceId: workspace.id,
                operationId: audit.operationId,
                resourceId: eventId,
              },
            }));
          await tx.appOutbox.create({
            data: {
              aggregateId: workspace.id + ":" + eventId,
              revision,
              eventType: "scouting.shifts.replaced",
              payload: {
                workspaceId: workspace.id,
                eventId,
                revision: updated.data.revision,
              },
            },
          });
          await tx.appAudit.create({ data: { ...audit, revision } });
          await entry.save(updated.data);
          return updated;
        });
      },
    },
  ];
}
