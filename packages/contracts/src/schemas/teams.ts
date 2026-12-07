import { Id, nullableTimestamp } from "./common.js";
import { Type } from "@sinclair/typebox";

export const FavoriteState = Type.Object(
  {
    teamId: Id,
    isFavorite: Type.Boolean(),
    revision: Id,
  },
  { additionalProperties: false },
);

export const FavoriteInput = Type.Object(
  { isFavorite: Type.Boolean() },
  { additionalProperties: false },
);

export const TeamScope = Type.Object(
  {
    season: Type.Integer({ minimum: 1992, maximum: 2200 }),
    eventIds: Type.Array(Id, { maxItems: 2000, uniqueItems: true }),
    sourceWorkspaceIds: Type.Array(Id, { maxItems: 1001, uniqueItems: true }),
    robotBuildId: Type.Union([Id, Type.Null()]),
    visibilityRevision: Id,
    aggregationPolicyId: Id,
    definitionRevision: Id,
  },
  { additionalProperties: false },
);

const Count = Type.Integer({ minimum: 0 });
const Availability = Type.Union([
  Type.Literal("available"),
  Type.Literal("missing"),
  Type.Literal("insufficient_data"),
  Type.Literal("unsupported"),
  Type.Literal("pending"),
]);
export const MetricDescriptor = Type.Object(
  {
    metricId: Id,
    definitionVersion: Id,
    label: Type.String(),
    shortLabel: Type.String(),
    categoryId: Id,
    unit: Type.String(),
    precision: Type.Integer({ minimum: 0, maximum: 6 }),
    direction: Type.Union([
      Type.Literal("higher"),
      Type.Literal("lower"),
      Type.Literal("neutral"),
    ]),
    renderer: Type.Union([
      Type.Literal("numeric"),
      Type.Literal("categorical"),
    ]),
    relatedMetricIds: Type.Array(Id, { maxItems: 200 }),
    definitionText: Type.String(),
  },
  { additionalProperties: false },
);
export const MetricValue = Type.Object(
  {
    value: Type.Union([Type.Number(), Type.Null()]),
    availability: Availability,
    reasonCode: Type.Union([Id, Type.Null()]),
    samples: Type.Object(
      {
        reportCount: Count,
        matchCount: Count,
        excludedReportCount: Count,
        missingMatchCount: Count,
      },
      { additionalProperties: false },
    ),
    rank: Type.Union([
      Type.Null(),
      Type.Object(
        {
          position: Type.Integer({ minimum: 1 }),
          population: Type.Integer({ minimum: 1 }),
          scopeLabel: Type.String(),
          method: Id,
        },
        { additionalProperties: false },
      ),
    ]),
    provenance: Type.Object(
      {
        origin: Type.Union([
          Type.Literal("lovat"),
          Type.Literal("tba"),
          Type.Literal("statbotics"),
          Type.Literal("match13"),
          Type.Literal("form"),
        ]),
        definitionVersion: Id,
        inputRevision: Id,
        updatedAt: nullableTimestamp,
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);
