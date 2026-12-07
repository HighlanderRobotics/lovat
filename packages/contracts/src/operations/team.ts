import type { OperationDefinition } from "./http.js";
import { Type } from "@sinclair/typebox";
import { Id, nullableTimestamp } from "../schemas/common.js";
import { ReportAttribution } from "../schemas/reports.js";
import { MatchLevel, MatchSummary, TeamRef } from "../schemas/events.js";
import {
  pagination,
  parameter,
  seasonQuery,
  sourceWorkspacesQuery,
} from "./http.js";
import {
  FavoriteInput,
  FavoriteState,
  MetricDescriptor,
  MetricValue,
  TeamScope,
} from "../schemas/teams.js";

const scopeQuery = [
  seasonQuery(),
  parameter(
    "eventIds",
    Type.Array(Id, { minItems: 1, maxItems: 20, uniqueItems: true }),
  ),
  sourceWorkspacesQuery,
  parameter("robotBuildId", Id),
] as const;

export const teamOperations = {
  "team.metrics": {
    method: "GET",
    path: "/v2/app/team/{teamId}/metrics",
    http: { conditional: true, query: scopeQuery },
    output: Type.Object(
      {
        team: TeamRef,
        scope: TeamScope,
        sourceSummary: Type.Object(
          {
            reportCount: Type.Integer({ minimum: 0 }),
            matchCount: Type.Integer({ minimum: 0 }),
          },
          { additionalProperties: false },
        ),
        groups: Type.Array(
          Type.Object(
            {
              categoryId: Id,
              label: Type.String(),
              order: Type.Integer({ minimum: 0 }),
              items: Type.Array(
                Type.Object(
                  {
                    descriptor: MetricDescriptor,
                    result: MetricValue,
                  },
                  { additionalProperties: false },
                ),
                { maxItems: 200 },
              ),
            },
            { additionalProperties: false },
          ),
          { maxItems: 200 },
        ),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "team.metric.detail": {
    method: "GET",
    path: "/v2/app/team/{teamId}/metrics/{metricId}",
    http: { conditional: true, query: [...scopeQuery, ...pagination()] },
    output: Type.Object(
      {
        team: TeamRef,
        scope: TeamScope,
        descriptor: MetricDescriptor,
        summary: MetricValue,
        comparison: Type.Object(
          {
            value: Type.Union([Type.Number(), Type.Null()]),
            availability: Type.Union([
              Type.Literal("available"),
              Type.Literal("missing"),
            ]),
            eligibleTeamCount: Type.Integer({ minimum: 0 }),
            definitionText: Type.String(),
            difference: Type.Union([Type.Number(), Type.Null()]),
          },
          { additionalProperties: false },
        ),
        items: Type.Array(
          Type.Object(
            {
              observationId: Id,
              eventId: Id,
              eventLabel: Type.String(),
              matchId: Id,
              matchLabel: Type.String(),
              participantId: Id,
              robotBuildId: Type.Union([Id, Type.Null()]),
              value: Type.Union([Type.Number(), Type.Null()]),
              availability: Type.Union([
                Type.Literal("available"),
                Type.Literal("missing"),
              ]),
              reportCount: Type.Integer({ minimum: 0 }),
              reportIds: Type.Array(Id, { maxItems: 100 }),
              reportIdsTruncated: Type.Boolean(),
            },
            { additionalProperties: false },
          ),
          { maxItems: 100 },
        ),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "team.matches": {
    method: "GET",
    path: "/v2/app/team/{teamId}/matches",
    http: {
      conditional: true,
      query: [...scopeQuery, parameter("level", MatchLevel), ...pagination()],
    },
    output: Type.Object(
      {
        team: TeamRef,
        scope: TeamScope,
        items: Type.Array(MatchSummary, { maxItems: 100 }),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "team.notes": {
    method: "GET",
    path: "/v2/app/team/{teamId}/notes",
    http: { conditional: true, query: [...scopeQuery, ...pagination()] },
    output: Type.Object(
      {
        team: TeamRef,
        scope: TeamScope,
        items: Type.Array(
          Type.Object(
            {
              noteId: Id,
              reportId: Id,
              eventId: Id,
              eventLabel: Type.String(),
              matchId: Id,
              matchLabel: Type.String(),
              text: Type.String(),
              attribution: ReportAttribution,
              noteRevision: Id,
              correctedAt: nullableTimestamp,
              canEditNotes: Type.Boolean(),
            },
            { additionalProperties: false },
          ),
          { maxItems: 100 },
        ),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "team.favorite.get": {
    method: "GET",
    path: "/v2/app/team/{teamId}/favorite",
    http: { conditional: true },
    output: FavoriteState,
    statuses: [200],
  },
  "team.favorite.set": {
    method: "PUT",
    path: "/v2/app/team/{teamId}/favorite",
    http: { ifMatch: true },
    input: FavoriteInput,
    output: FavoriteState,
    statuses: [200],
  },
} as const satisfies Record<string, OperationDefinition>;
