import type { Static } from "@sinclair/typebox";
import type { ScoutingShift } from "@lovat/contracts";
import { z } from "zod";
import { stationFields, stationSelect } from "../../../services/collection.js";
import { canonical, digest } from "../../platform/crypto.js";
import type { Transaction } from "../../platform/database.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";

export type Shift = Static<typeof ScoutingShift>;
export const stations = ["R1", "R2", "R3", "B1", "B2", "B3"] as const;
type Station = (typeof stations)[number];
const stationForIndex = (index: number) => stations[index]!;

export async function loadShiftPlan(
  tx: Transaction,
  eventId: string,
  teamNumber: number,
) {
  const mapping = await tx.appResourceMapping.findUnique({
    where: { id: eventId },
  });
  if (mapping?.kind !== "event") fail(404, "resource_not_found");
  const tournamentKey = mapping.legacyKey;
  const event = await tx.tournament.findUnique({
    where: { key: tournamentKey },
    select: { startDate: true, seasonYear: true },
  });
  if (!event) fail(404, "resource_not_found");
  if (!event.startDate || !event.seasonYear) fail(503, "schedule_unavailable");
  const [matches, stored] = await Promise.all([
    tx.match.findMany({
      where: { tournamentKey },
      select: {
        key: true,
        competitionLevel: true,
        matchNumber: true,
        status: true,
        postResultTime: true,
        teamSlots: {
          select: {
            key: true,
            alliance: true,
            station: true,
            teamNumber: true,
            team: { select: { name: true } },
            robotBuild: { select: { id: true, displayName: true } },
            surrogate: true,
            disqualified: true,
            matchType: true,
            matchNumber: true,
            scoutReports: {
              where: {
                training: false,
                scouter: { sourceTeamNumber: teamNumber },
              },
              select: { uuid: true },
              take: 1,
            },
            gameReports: {
              where: {
                training: false,
                scouter: { sourceTeamNumber: teamNumber },
              },
              select: { uuid: true },
              take: 1,
            },
          },
        },
      },
      take: 1001,
    }),
    tx.scouterScheduleShift.findMany({
      where: { tournamentKey, sourceTeamNumber: teamNumber },
      select: {
        uuid: true,
        label: true,
        startMatchOrdinalNumber: true,
        endMatchOrdinalNumber: true,
        ...stationSelect,
      },
      orderBy: [{ startMatchOrdinalNumber: "asc" }, { uuid: "asc" }],
      take: 101,
    }),
  ]);
  if (matches.length > 1000 || stored.length > 100)
    fail(503, "projection_too_large");
  const ids = await resourceIds(
    tx,
    "match",
    matches.map((match) => match.key),
  );
  const lastQual = Math.max(
    0,
    ...matches
      .filter((match) => match.competitionLevel === "QUALIFICATION")
      .flatMap((match) => [
        match.matchNumber,
        ...match.teamSlots
          .filter((slot) => slot.matchType === "QUALIFICATION")
          .map((slot) => slot.matchNumber),
      ]),
  );
  const schedule = matches
    .map((match) => {
      const level: Shift["competitionLevel"] =
        match.competitionLevel === "QUALIFICATION"
          ? "quals"
          : match.competitionLevel === "FINAL"
            ? "finals"
            : "elims";
      const slots = [...match.teamSlots].sort((a, b) =>
        a.key.localeCompare(b.key),
      );
      const matchNumber = slots[0]?.matchNumber;
      const correctStation =
        slots.length === 6 &&
        slots.every(
          (slot, index) =>
            slot.key.endsWith("_" + index) &&
            slot.matchNumber === matchNumber &&
            slot.matchType ===
              (level === "quals" ? "QUALIFICATION" : "ELIMINATION") &&
            slot.station === (index % 3) + 1 &&
            slot.alliance === (index < 3 ? "RED" : "BLUE"),
        );
      return {
        id: ids.get(match.key)!,
        level,
        status: match.status,
        postResultTime: match.postResultTime,
        matchNumber: match.matchNumber,
        slots,
        ordinal:
          matchNumber == null
            ? null
            : level === "quals"
              ? matchNumber
              : lastQual + matchNumber,
        compatible:
          correctStation &&
          match.status !== "CANCELED" &&
          (level === "quals" || lastQual > 0),
        locked:
          match.status === "COMPLETED" ||
          match.status === "IN_PROGRESS" ||
          slots.some(
            (slot) =>
              slot.scoutReports.length > 0 || slot.gameReports.length > 0,
          ),
        teamSlots: slots.map((slot) => [
          slot.key,
          slot.teamNumber,
          slot.station,
          slot.alliance,
        ]),
      };
    })
    .sort(
      (a, b) =>
        (a.ordinal ?? Infinity) - (b.ordinal ?? Infinity) ||
        a.id.localeCompare(b.id),
    );
  const byOrdinal = new Map<number, (typeof schedule)[number]>();
  for (const match of schedule) {
    if (match.ordinal === null) continue;
    if (byOrdinal.has(match.ordinal)) fail(503, "legacy_schedule_unavailable");
    byOrdinal.set(match.ordinal, match);
  }
  const byId = new Map(schedule.map((match) => [match.id, match]));
  const scheduleRevision = digest(
    canonical(
      schedule.map(({ id, level, ordinal, compatible, teamSlots }) => ({
        id,
        level,
        ordinal,
        compatible,
        teamSlots,
      })),
    ),
  );
  const items = stored.map((row) => {
    const first = byOrdinal.get(row.startMatchOrdinalNumber);
    const last = byOrdinal.get(row.endMatchOrdinalNumber);
    if (!first || !last || first.level !== last.level)
      fail(503, "legacy_schedule_unavailable");
    return {
      shiftId: row.uuid,
      ...(row.label !== null ? { label: row.label } : {}),
      competitionLevel: first.level,
      fromMatchId: first.id,
      toMatchId: last.id,
      slots: Object.fromEntries(
        stationFields.map((field, index) => [
          stationForIndex(index),
          row[field].map((person) => person.uuid).sort(),
        ]),
      ) as Shift["slots"],
    };
  });
  const revision = digest(canonical(items));
  return {
    eventId,
    tournamentKey,
    teamNumber,
    scheduleRevision,
    revision,
    items,
    nextCursor: null,
    generatedAt: event.startDate.toISOString(),
    schedule,
    byId,
    stored,
  };
}

export type ShiftState = Awaited<ReturnType<typeof loadShiftPlan>>;
export function canonicalPlan(state: ShiftState) {
  const { eventId, scheduleRevision, revision, items, nextCursor } = state;
  return {
    data: { eventId, scheduleRevision, revision, items, nextCursor },
    generatedAt: state.generatedAt,
    dataRevision: revision,
  };
}

export function planRanges(state: ShiftState, desired: readonly Shift[]) {
  if (new Set(desired.map((shift) => shift.shiftId)).size !== desired.length)
    fail(422, "invalid_range");
  const old = new Set(state.items.map((item) => item.shiftId));
  const rows = desired
    .map((shift) => {
      const first = state.byId.get(shift.fromMatchId),
        last = state.byId.get(shift.toMatchId);
      if (
        (!old.has(shift.shiftId) &&
          !z.uuid().safeParse(shift.shiftId).success) ||
        !first ||
        !last ||
        first.ordinal === null ||
        last.ordinal === null ||
        first.ordinal > last.ordinal ||
        shift.competitionLevel !== first.level ||
        first.level !== last.level
      )
        fail(422, "invalid_range");
      const members = state.schedule.filter(
        (match) =>
          match.ordinal !== null &&
          match.ordinal >= first.ordinal! &&
          match.ordinal <= last.ordinal!,
      );
      if (
        members.length !== last.ordinal - first.ordinal + 1 ||
        members.some(
          (match) => !match.compatible || match.level !== first.level,
        )
      )
        fail(409, "legacy_schedule_unavailable");
      const people = stations.flatMap((station) => shift.slots[station]);
      if (new Set(people).size !== people.length)
        fail(422, "simultaneous_assignment");
      return {
        start: first.ordinal,
        end: last.ordinal,
        shift: {
          ...shift,
          ...(shift.label !== undefined
            ? { label: shift.label.normalize("NFC").trim() }
            : {}),
          slots: Object.fromEntries(
            stations.map((station) => [
              station,
              [...shift.slots[station]].sort(),
            ]),
          ) as Shift["slots"],
        },
      };
    })
    .sort(
      (a, b) =>
        a.start - b.start || a.shift.shiftId.localeCompare(b.shift.shiftId),
    );
  if (rows.some((row, index) => index > 0 && rows[index - 1]!.end >= row.start))
    fail(422, "overlapping_range");
  return rows;
}

export function keepProtected(
  state: ShiftState,
  desired: ReturnType<typeof planRanges>,
) {
  const empty = Object.fromEntries(
    stations.map((station) => [station, []]),
  ) as unknown as Record<Station, string[]>;
  for (const match of state.schedule) {
    if (!match.locked || match.ordinal === null) continue;
    const ordinal = match.ordinal;
    const old = state.stored.find(
      (row) =>
        row.startMatchOrdinalNumber <= ordinal &&
        row.endMatchOrdinalNumber >= ordinal,
    );
    const next =
      desired.find((row) => row.start <= ordinal && row.end >= ordinal)?.shift
        .slots ?? empty;
    const previousSlots = old
      ? Object.fromEntries(
          stationFields.map((field, index) => [
            stationForIndex(index),
            old[field].map((person) => person.uuid).sort(),
          ]),
        )
      : empty;
    if (canonical(previousSlots) !== canonical(next))
      fail(409, "protected_assignment");
  }
}
