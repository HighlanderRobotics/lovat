import { Type } from "@sinclair/typebox";
import { Id, Timestamp } from "../schemas/common.js";
import {
  parameter,
  seasonQuery,
  sourceWorkspacesQuery,
  type OperationDefinition,
} from "./http.js";

export const picklistOperations = {
  "picklists.preview": {
    method: "POST",
    path: "/v2/app/picklists/preview",
    statuses: [200],
    input: Type.Object(
      {
        scope: Type.Object(
          {
            season: Type.Integer({ minimum: 1992, maximum: 2200 }),
            eventId: Id,
            eventIds: Type.Array(Id, {
              minItems: 1,
              maxItems: 20,
              uniqueItems: true,
            }),
            sourceWorkspaceIds: Type.Array(Id, {
              minItems: 1,
              maxItems: 50,
              uniqueItems: true,
            }),
            robotBuildIdsByTeam: Type.Optional(
              Type.Record(Id, Id, { maxProperties: 256 }),
            ),
          },
          { additionalProperties: false },
        ),
        weights: Type.Array(
          Type.Object(
            {
              metricId: Id,
              weight: Type.Number({ minimum: 0, maximum: 6, multipleOf: 0.5 }),
            },
            { additionalProperties: false },
          ),
          { minItems: 1, maxItems: 32 },
        ),
        algorithmVersion: Type.Optional(Id),
      },
      { additionalProperties: false },
    ),
    output: Type.Object(
      {
        previewId: Id,
        candidateDefinitionHash: Id,
        inputRevision: Id,
        cohortRevision: Id,
        computedAt: Timestamp,
        status: Type.Literal("ready"),
        rows: Type.Array(
          Type.Object(
            {
              teamId: Id,
              teamNumber: Type.Integer({ minimum: 1 }),
              name: Type.String(),
              position: Type.Integer({ minimum: 1 }),
              score: Type.Union([
                Type.Number({ minimum: 0, maximum: 100 }),
                Type.Null(),
              ]),
              scoreStatus: Type.Union([
                Type.Literal("complete"),
                Type.Literal("insufficient_data"),
              ]),
              missingMetricIds: Type.Array(Id, { maxItems: 32 }),
            },
            { additionalProperties: false },
          ),
          { maxItems: 256 },
        ),
      },
      { additionalProperties: false },
    ),
  },
  "picklists.catalog": {
    method: "GET",
    path: "/v2/app/picklists/catalog",
    statuses: [200],
    http: {
      conditional: true,
      query: [
        seasonQuery(true),
        parameter("eventId", Id, true),
        parameter(
          "eventIds",
          Type.Array(Id, { minItems: 1, maxItems: 20, uniqueItems: true }),
        ),
        sourceWorkspacesQuery,
      ],
    },
    output: Type.Object(
      {
        catalogVersion: Id,
        metrics: Type.Array(
          Type.Object(
            {
              metricId: Id,
              label: Type.String(),
              unit: Type.String(),
              valueType: Type.Union([
                Type.Literal("numeric"),
                Type.Literal("categorical"),
              ]),
              direction: Type.Union([
                Type.Literal("higher"),
                Type.Literal("lower"),
                Type.Literal("neutral"),
              ]),
              aggregation: Id,
              minimumSampleCount: Type.Integer({ minimum: 1 }),
              categoricalMappingVersion: Type.Union([Id, Type.Null()]),
              eligible: Type.Boolean(),
              reasonCode: Type.Union([Id, Type.Null()]),
            },
            { additionalProperties: false },
          ),
          { maxItems: 200 },
        ),
        cohort: Type.Object(
          {
            teamCount: Type.Integer({ minimum: 0, maximum: 256 }),
            revision: Id,
          },
          { additionalProperties: false },
        ),
        availableInputRevision: Id,
      },
      { additionalProperties: false },
    ),
  },
} as const satisfies Record<string, OperationDefinition>;
