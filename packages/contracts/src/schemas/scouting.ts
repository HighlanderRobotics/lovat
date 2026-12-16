import { Id } from "./common.js";
import { ParticipantRef } from "./events.js";
import { Type } from "@sinclair/typebox";

export const ShiftStations = Type.Object(
  {
    R1: Type.Array(Id, { maxItems: 8 }),
    R2: Type.Array(Id, { maxItems: 8 }),
    R3: Type.Array(Id, { maxItems: 8 }),
    B1: Type.Array(Id, { maxItems: 8 }),
    B2: Type.Array(Id, { maxItems: 8 }),
    B3: Type.Array(Id, { maxItems: 8 }),
  },
  { additionalProperties: false },
);

export const ScoutingShift = Type.Object(
  {
    shiftId: Id,
    label: Type.Optional(Type.String({ maxLength: 160 })),
    competitionLevel: Type.Union([
      Type.Literal("quals"),
      Type.Literal("elims"),
      Type.Literal("finals"),
    ]),
    fromMatchId: Id,
    toMatchId: Id,
    slots: ShiftStations,
  },
  { additionalProperties: false },
);

export const ScoutingShiftPlan = Type.Object(
  {
    eventId: Id,
    scheduleRevision: Id,
    revision: Id,
    items: Type.Array(ScoutingShift, { maxItems: 100 }),
    nextCursor: Type.Null(),
  },
  { additionalProperties: false },
);

export const AssignmentState = Type.Union([
  Type.Literal("pending"),
  Type.Literal("complete"),
  Type.Literal("missed"),
  Type.Literal("unknown"),
  Type.Literal("locked"),
]);

export const CoverageSlot = Type.Object(
  {
    station: Type.String(),
    participant: Type.Union([ParticipantRef, Type.Null()]),
    assignments: Type.Array(
      Type.Object(
        {
          scouterId: Id,
          displayName: Type.String(),
          state: AssignmentState,
        },
        { additionalProperties: false },
      ),
    ),
    reportCount: Type.Integer({ minimum: 0 }),
    coveredByAny: Type.Boolean(),
    completedAssignmentCount: Type.Integer({ minimum: 0 }),
    state: Type.Union([
      Type.Literal("unassigned"),
      Type.Literal("pending"),
      Type.Literal("partial"),
      Type.Literal("complete"),
      Type.Literal("missed"),
      Type.Literal("unknown"),
    ]),
  },
  { additionalProperties: false },
);

export const CoverageCount = Type.Integer({ minimum: 0 });
