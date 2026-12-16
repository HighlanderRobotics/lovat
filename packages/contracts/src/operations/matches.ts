import { Type } from "@sinclair/typebox";
import { Id, nullableTimestamp } from "../schemas/common.js";
import { Alliance } from "../schemas/events.js";
import { ReportAttribution, ReportReliability } from "../schemas/reports.js";
import {
  pagination,
  parameter,
  sourceWorkspacesQuery,
  type OperationDefinition,
} from "./http.js";

const ReportSummary = Type.Object(
  {
    reportId: Id,
    participantId: Id,
    matchId: Id,
    captureRevision: Id,
    reportSchemaVersion: Id,
    attribution: ReportAttribution,
    reliability: ReportReliability,
    metric: Type.Union([
      Type.Null(),
      Type.Object(
        {
          metricId: Id,
          value: Type.Union([Type.Number(), Type.Null()]),
          unit: Type.String(),
          precision: Type.Integer({ minimum: 0, maximum: 6 }),
        },
        { additionalProperties: false },
      ),
    ]),
    note: Type.Union([
      Type.Null(),
      Type.Object(
        {
          text: Type.String(),
          revision: Id,
          correctedAt: nullableTimestamp,
        },
        { additionalProperties: false },
      ),
    ]),
    isFlaggedByMe: Type.Boolean(),
  },
  { additionalProperties: false },
);

export const matchOperations = {
  "matches.reports": {
    method: "GET",
    path: "/v2/app/matches/{matchId}/reports",
    http: {
      conditional: true,
      query: [
        parameter("participantId", Id),
        parameter("alliance", Alliance),
        parameter("hasNotes", Type.Boolean()),
        parameter("metricId", Id),
        sourceWorkspacesQuery,
        ...pagination(),
      ],
    },
    output: Type.Object(
      {
        matchId: Id,
        items: Type.Array(ReportSummary, { maxItems: 100 }),
        visibleReportCount: Type.Integer({ minimum: 0 }),
        nextCursor: Type.Union([
          Id,
          Type.String({ maxLength: 2048 }),
          Type.Null(),
        ]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
} as const satisfies Record<string, OperationDefinition>;
