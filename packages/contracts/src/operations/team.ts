import type { OperationDefinition } from "./http.js";
import { Type } from "@sinclair/typebox";
import { Id, Timestamp, nullableTimestamp } from "../schemas/common.js";
import { MetricDescriptor, MetricValue } from "../schemas/metrics.js";
import { ReportAttribution } from "../schemas/reports.js";
import { MatchLevel, MatchSummary, TeamRef } from "../schemas/events.js";
import {
  pagination,
  parameter,
  seasonQuery,
  sourceWorkspacesQuery,
} from "./http.js";
import {
  BreakdownSummary,
  FavoriteInput,
  FavoriteState,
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
  "team.overview": {
    method: "GET",
    path: "/v2/app/team/{teamId}/overview",
    http: { conditional: true, query: scopeQuery },
    output: Type.Object(
      {
        team: TeamRef,
        scope: TeamScope,
        participantIds: Type.Array(Id, { maxItems: 2000 }),
        photoMediaId: Type.Union([Id, Type.Null()]),
        official: Type.Object(
          {
            eventId: Type.Union([Id, Type.Null()]),
            rank: Type.Union([Type.Integer({ minimum: 1 }), Type.Null()]),
            record: Type.Union([
              Type.Object(
                {
                  wins: Type.Integer({ minimum: 0 }),
                  losses: Type.Integer({ minimum: 0 }),
                  ties: Type.Integer({ minimum: 0 }),
                },
                { additionalProperties: false },
              ),
              Type.Null(),
            ]),
          },
          { additionalProperties: false },
        ),
        metrics: Type.Array(
          Type.Object(
            { descriptor: MetricDescriptor, result: MetricValue },
            { additionalProperties: false },
          ),
          { maxItems: 5 },
        ),
        history: Type.Object(
          {
            state: Type.Union([
              Type.Literal("available"),
              Type.Literal("pending"),
              Type.Literal("unavailable"),
            ]),
            text: Type.Union([Type.String(), Type.Null()]),
            generatedAt: nullableTimestamp,
            authoring: Type.Union([
              Type.Literal("generated"),
              Type.Literal("curated"),
              Type.Null(),
            ]),
            sources: Type.Array(
              Type.Object(
                {
                  title: Type.String(),
                  url: Type.String({ format: "uri" }),
                  retrievedAt: Timestamp,
                },
                { additionalProperties: false },
              ),
              { maxItems: 20 },
            ),
          },
          { additionalProperties: false },
        ),
        scoreSeries: Type.Object(
          {
            definitionVersion: Id,
            unit: Type.String(),
            items: Type.Array(
              Type.Object(
                {
                  matchId: Id,
                  eventId: Id,
                  label: Type.String(),
                  total: Type.Union([Type.Number(), Type.Null()]),
                  auto: Type.Union([Type.Number(), Type.Null()]),
                  teleop: Type.Union([Type.Number(), Type.Null()]),
                },
                { additionalProperties: false },
              ),
              { maxItems: 100 },
            ),
            truncated: Type.Boolean(),
          },
          { additionalProperties: false },
        ),
        favorite: Type.Object(
          {
            ...FavoriteState.properties,
            resourceEtag: Type.String(),
          },
          { additionalProperties: false },
        ),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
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
  "team.breakdowns": {
    method: "GET",
    path: "/v2/app/team/{teamId}/breakdowns",
    http: { conditional: true, query: scopeQuery },
    output: Type.Object(
      {
        team: TeamRef,
        scope: TeamScope,
        items: Type.Array(BreakdownSummary, { maxItems: 200 }),
        nextCursor: Type.Null(),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "team.breakdown.detail": {
    method: "GET",
    path: "/v2/app/team/{teamId}/breakdowns/{metricId}",
    http: {
      conditional: true,
      query: [
        ...scopeQuery,
        ...pagination(),
        parameter(
          "optionIds",
          Type.Array(Id, { minItems: 1, maxItems: 20, uniqueItems: true }),
        ),
      ],
    },
    output: Type.Object(
      {
        team: TeamRef,
        scope: TeamScope,
        summary: BreakdownSummary,
        items: Type.Array(
          Type.Object(
            {
              observationId: Id,
              eventId: Id,
              eventLabel: Type.String(),
              matchId: Id,
              matchLabel: Type.String(),
              selectedOptionIds: Type.Array(Id, { maxItems: 100 }),
              reportId: Id,
              attribution: ReportAttribution,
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
