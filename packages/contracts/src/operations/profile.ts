import type { OperationDefinition } from "./http.js";
import { Profile } from "../schemas/profiles.js";
import { Type } from "@sinclair/typebox";

export const profileOperations = {
  "profile.get": {
    method: "GET",
    path: "/v2/app/me",
    http: { conditional: true },
    output: Profile,
    statuses: [200],
  },
  "profile.update": {
    method: "PATCH",
    path: "/v2/app/me",
    http: { ifMatch: true },
    input: Type.Object(
      { displayName: Type.String({ maxLength: 512 }) },
      { additionalProperties: false },
    ),
    output: Profile,
    statuses: [200],
  },
} as const satisfies Record<string, OperationDefinition>;
