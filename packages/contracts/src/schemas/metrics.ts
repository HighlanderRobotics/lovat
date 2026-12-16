import { Type } from "@sinclair/typebox";
import { Id, nullableTimestamp } from "./common.js";

const count = Type.Integer({ minimum: 0 });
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
    relatedMetricIds: Type.Array(Id),
    definitionText: Type.String(),
  },
  { additionalProperties: false },
);

export const MetricValue = Type.Object(
  {
    value: Type.Union([Type.Number(), Type.Null()]),
    availability: Type.Union([
      Type.Literal("available"),
      Type.Literal("missing"),
      Type.Literal("insufficient_data"),
      Type.Literal("unsupported"),
      Type.Literal("pending"),
    ]),
    reasonCode: Type.Union([Type.String(), Type.Null()]),
    samples: Type.Object(
      {
        reportCount: count,
        matchCount: count,
        excludedReportCount: count,
        missingMatchCount: count,
      },
      { additionalProperties: false },
    ),
    rank: Type.Union([
      Type.Object(
        {
          position: Type.Integer({ minimum: 1 }),
          population: Type.Integer({ minimum: 1 }),
          scopeLabel: Type.String(),
          method: Type.String(),
        },
        { additionalProperties: false },
      ),
      Type.Null(),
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
