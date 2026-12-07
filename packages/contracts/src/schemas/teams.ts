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
