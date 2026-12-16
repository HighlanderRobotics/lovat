import { Id, nullableTimestamp, Timestamp } from "./common.js";
import { Type } from "@sinclair/typebox";

export const ReportFlag = Type.Object(
  {
    reportId: Id,
    isFlagged: Type.Boolean(),
    revision: Id,
  },
  { additionalProperties: false },
);

export const ReportNotes = Type.Object(
  {
    reportId: Id,
    text: Type.String(),
    revision: Id,
    originalSubmittedAt: Timestamp,
    correctedAt: Type.Union([Timestamp, Type.Null()]),
    correctedBy: Type.Union([
      Type.Object(
        { displayName: Type.String() },
        { additionalProperties: false },
      ),
      Type.Null(),
    ]),
    canEdit: Type.Boolean(),
  },
  { additionalProperties: false },
);

export const TimelineItem = Type.Object(
  {
    reportEventId: Id,
    sequence: Type.Integer({ minimum: 0 }),
    eventType: Type.String(),
    elapsedMs: Type.Union([Type.Number(), Type.Null()]),
    phaseId: Type.Union([Id, Type.Null()]),
    label: Type.String(),
    rendering: Type.Union([Type.Literal("known"), Type.Literal("unknown")]),
    anomalies: Type.Array(
      Type.Union([
        Type.Literal("clock_before_start"),
        Type.Literal("clock_out_of_order"),
        Type.Literal("missing_time"),
        Type.Literal("unknown_type"),
      ]),
    ),
  },
  { additionalProperties: false },
);

export const ReportAttribution = Type.Object(
  {
    sourceWorkspace: Type.Object(
      {
        workspaceId: Id,
        displayName: Type.String(),
        teamNumber: Type.Union([Type.Integer(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    scouter: Type.Object(
      {
        displayName: Type.String(),
        attributionKind: Type.Union([
          Type.Literal("named"),
          Type.Literal("shared_alias"),
          Type.Literal("unknown"),
        ]),
      },
      { additionalProperties: false },
    ),
    observedAt: nullableTimestamp,
    submittedAt: Timestamp,
  },
  { additionalProperties: false },
);

export const ReportReliability = Type.Union([
  Type.Literal("unverified"),
  Type.Literal("verified"),
  Type.Literal("flagged"),
  Type.Literal("bad_report"),
  Type.Literal("unknown"),
]);
