import { Id } from "./common.js";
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
export const BreakdownSummary = Type.Object(
  {
    metricId: Id,
    definitionVersion: Id,
    label: Type.String(),
    selectionKind: Type.Union([
      Type.Literal("single"),
      Type.Literal("multiple"),
    ]),
    denominatorKind: Type.Union([
      Type.Literal("robot_match"),
      Type.Literal("report"),
      Type.Literal("answered_response"),
    ]),
    answeredCount: Count,
    missingCount: Count,
    options: Type.Array(
      Type.Object(
        {
          optionId: Id,
          label: Type.String(),
          count: Count,
          share: Type.Union([
            Type.Number({ minimum: 0, maximum: 1 }),
            Type.Null(),
          ]),
        },
        { additionalProperties: false },
      ),
      { maxItems: 100 },
    ),
  },
  { additionalProperties: false },
);
