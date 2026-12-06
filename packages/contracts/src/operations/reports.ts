import { EventRef, MatchSummary, ParticipantRef } from "../schemas/events.js";
import { MetricDescriptor, MetricValue } from "../schemas/metrics.js";
import { ReportAttribution, ReportReliability } from "../schemas/reports.js";
import type { OperationDefinition } from "./http.js";
import { pagination } from "./http.js";
import { Id } from "../schemas/common.js";
import { ReportFlag, ReportNotes, TimelineItem } from "../schemas/reports.js";
import { Type } from "@sinclair/typebox";

export const reportsOperations = {
  "reports.detail": {
    method: "GET",
    path: "/v2/app/reports/{reportId}",
    http: { conditional: true, minimumRevision: true },
    output: Type.Object(
      {
        reportId: Id,
        captureRevision: Id,
        reportSchemaVersion: Id,
        event: EventRef,
        match: MatchSummary,
        participant: ParticipantRef,
        attribution: ReportAttribution,
        metricsStatus: Type.Union([
          Type.Literal("available"),
          Type.Literal("partial"),
          Type.Literal("unsupported"),
        ]),
        groups: Type.Array(
          Type.Object(
            {
              id: Id,
              label: Type.String(),
              items: Type.Array(
                Type.Object(
                  { descriptor: MetricDescriptor, result: MetricValue },
                  { additionalProperties: false },
                ),
              ),
            },
            { additionalProperties: false },
          ),
        ),
        roles: Type.Array(
          Type.Object(
            { optionId: Id, label: Type.String() },
            { additionalProperties: false },
          ),
        ),
        reliability: ReportReliability,
        notes: Type.Composite(
          [ReportNotes, Type.Object({ resourceEtag: Type.String() })],
          { additionalProperties: false },
        ),
        flag: Type.Composite(
          [ReportFlag, Type.Object({ resourceEtag: Type.String() })],
          { additionalProperties: false },
        ),
        capabilities: Type.Object(
          { canFlag: Type.Boolean(), canEditNotes: Type.Boolean() },
          { additionalProperties: false },
        ),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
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
