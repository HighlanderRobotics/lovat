import { Role } from "../schemas/common.js";
import type { OperationDefinition } from "./http.js";
import { parameter, pagination, searchQuery } from "./http.js";
import { Member } from "../schemas/members.js";
import { Type } from "@sinclair/typebox";

export const membersOperations = {
  "members.list": {
    method: "GET",
    path: "/v2/app/members",
    http: {
      conditional: true,
      query: [
        searchQuery(),
        parameter("role", Role),
        parameter("eligibleForPromotion", Type.Boolean()),
        ...pagination(),
      ],
    },
    output: Type.Object(
      {
        items: Type.Array(Member, { maxItems: 100 }),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "members.get": {
    method: "GET",
    path: "/v2/app/members/{membershipId}",
    http: { conditional: true },
    output: Member,
    statuses: [200],
  },
  "members.update": {
    method: "PATCH",
    path: "/v2/app/members/{membershipId}",
    http: { ifMatch: true },
    input: Type.Object(
      {
        workspaceDisplayNameOverride: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    output: Member,
    statuses: [200],
  },
} as const satisfies Record<string, OperationDefinition>;
