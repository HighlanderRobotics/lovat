import type { OperationDefinition } from "./http.js";
import { pagination, searchQuery } from "./http.js";
import { Id, Role } from "../schemas/common.js";
import { OnboardingTeam } from "../schemas/onboarding.js";
import { Type } from "@sinclair/typebox";

export const onboardingOperations = {
  "onboarding.requestCode": {
    method: "POST",
    path: "/v2/app/onboarding/code-requests",
    input: Type.Object({ teamId: Id }, { additionalProperties: false }),
    output: Type.Object(
      { status: Type.Literal("accepted") },
      { additionalProperties: false },
    ),
    statuses: [202],
  },
  "onboarding.skipTeam": {
    method: "POST",
    path: "/v2/app/onboarding/skip-team",
    input: Type.Object({}, { additionalProperties: false }),
    output: Type.Object(
      {
        next: Type.Literal("ready"),
        workspace: Type.Null(),
        role: Type.Null(),
        pendingClaimId: Type.Union([Id, Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "onboarding.teams.search": {
    method: "GET",
    path: "/v2/app/onboarding/teams",
    http: { query: [searchQuery(true), ...pagination(50, 30)] },
    output: Type.Object(
      {
        items: Type.Array(OnboardingTeam, { maxItems: 50 }),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "onboarding.join": {
    method: "POST",
    path: "/v2/app/onboarding/join",
    input: Type.Object(
      {
        teamId: Id,
        code: Type.String({ minLength: 1, maxLength: 128 }),
      },
      { additionalProperties: false },
    ),
    output: Type.Object(
      {
        workspaceId: Id,
        membershipId: Id,
        role: Role,
        next: Type.Union([
          Type.Literal("sourceIntroRequired"),
          Type.Literal("ready"),
        ]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "onboarding.complete": {
    method: "POST",
    path: "/v2/app/onboarding/complete",
    input: Type.Object({}, { additionalProperties: false }),
    output: Type.Object(
      { next: Type.Literal("ready") },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
} as const satisfies Record<string, OperationDefinition>;
