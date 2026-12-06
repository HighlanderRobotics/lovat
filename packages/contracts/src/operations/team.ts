import type { OperationDefinition } from "./http.js";
import { FavoriteInput, FavoriteState } from "../schemas/teams.js";

export const teamOperations = {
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
