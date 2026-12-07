import { Id, Role } from "../schemas/common.js";
import type { OperationDefinition } from "./http.js";
import { parameter, pagination, searchQuery } from "./http.js";
import { Member } from "../schemas/members.js";
import { Type } from "@sinclair/typebox";

export const membersOperations = {
  "members.promote": {
    method: "POST",
    path: "/v2/app/members/promotions",
    input: Type.Object(
      {
        members: Type.Array(
          Type.Object(
            {
              membershipId: Id,
              etag: Type.String({ pattern: '^"[A-Za-z0-9_-]{43}"$' }),
            },
            { additionalProperties: false },
          ),
          { minItems: 1, maxItems: 100 },
        ),
      },
      { additionalProperties: false },
    ),
    output: Type.Object(
      {
        promotedIds: Type.Array(Id, { minItems: 1, maxItems: 100 }),
        role: Type.Literal("admin"),
        membershipRevision: Id,
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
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
  "members.remove": {
    method: "DELETE",
    path: "/v2/app/members/{membershipId}",
    http: { ifMatch: true },
    output: Type.Null(),
    statuses: [204],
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
