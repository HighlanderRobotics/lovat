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
