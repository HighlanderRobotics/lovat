import type { OperationDefinition } from "./http.js";
import { pagination } from "./http.js";
import { Id } from "../schemas/common.js";
import { ReportFlag, ReportNotes, TimelineItem } from "../schemas/reports.js";
import { Type } from "@sinclair/typebox";

export const reportsOperations = {
  "reports.flag.get": {
    method: "GET",
    path: "/v2/app/reports/{reportId}/flag",
    http: { conditional: true, minimumRevision: true },
    output: ReportFlag,
    statuses: [200],
  },
  "reports.flag.set": {
    method: "PUT",
    path: "/v2/app/reports/{reportId}/flag",
    http: { ifMatch: true },
    input: Type.Object(
      { isFlagged: Type.Boolean() },
      { additionalProperties: false },
    ),
    output: ReportFlag,
    statuses: [200],
  },
  "reports.notes.get": {
    method: "GET",
    path: "/v2/app/reports/{reportId}/notes",
    http: { conditional: true, minimumRevision: true },
    output: ReportNotes,
    statuses: [200],
  },
  "reports.notes.update": {
    method: "PATCH",
    path: "/v2/app/reports/{reportId}/notes",
    http: { ifMatch: true },
    input: Type.Object(
      { text: Type.String() },
      { additionalProperties: false },
    ),
    output: ReportNotes,
    statuses: [200],
  },
  "reports.timeline": {
    method: "GET",
    path: "/v2/app/reports/{reportId}/timeline",
    http: { conditional: true, query: pagination() },
    output: Type.Object(
      {
        reportId: Id,
        captureRevision: Id,
        seasonDefinitionVersion: Id,
        timingStatus: Type.Union([
          Type.Literal("available"),
          Type.Literal("partial"),
          Type.Literal("unavailable"),
        ]),
        items: Type.Array(TimelineItem, { maxItems: 100 }),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
} as const satisfies Record<string, OperationDefinition>;
