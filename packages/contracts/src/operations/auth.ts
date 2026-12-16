import type { OperationDefinition } from "./http.js";
import { parameter, pagination } from "./http.js";
import {
  Bootstrap,
  Challenge,
  ChallengeInput,
  Registration,
  RegistrationInput,
  Revocation,
  SessionSummary,
} from "../schemas/auth.js";
import { Type } from "@sinclair/typebox";

export const authOperations = {
  "auth.createChallenge": {
    method: "POST",
    path: "/v2/app/auth/challenges",
    http: { authentication: "anonymous" },
    input: ChallengeInput,
    output: Challenge,
    statuses: [201],
  },
  "auth.registerSession": {
    method: "POST",
    path: "/v2/app/auth/sessions",
    http: { authentication: "proof" },
    input: RegistrationInput,
    output: Registration,
    statuses: [200, 201],
  },
  "auth.getBootstrap": {
    method: "GET",
    path: "/v2/app/auth/bootstrap",
    http: { query: [parameter("clientSchemaVersion", Type.Literal(2))] },
    output: Bootstrap,
    statuses: [200],
  },
  "auth.listSessions": {
    method: "GET",
    path: "/v2/app/auth/sessions",
    http: {
      query: [
        ...pagination(50),
        parameter(
          "status",
          Type.String({ enum: ["active", "all"], default: "active" }),
        ),
      ],
    },
    output: Type.Object(
      {
        items: Type.Array(SessionSummary, { maxItems: 50 }),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "auth.revokeSession": {
    method: "DELETE",
    path: "/v2/app/auth/sessions/{sessionId}",
    output: Revocation,
    statuses: [200],
  },
  "auth.revokeOtherSessions": {
    method: "POST",
    path: "/v2/app/auth/sessions/revoke-others",
    input: Type.Object({}, { additionalProperties: false }),
    output: Type.Object(
      {
        revokedCount: Type.Integer({ minimum: 0 }),
        providerRevocation: Type.Literal("unsupported"),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "auth.logout": {
    method: "POST",
    path: "/v2/app/auth/logout",
    input: Type.Object(
      { providerLogout: Type.Optional(Type.Boolean()) },
      { additionalProperties: false },
    ),
    output: Revocation,
    statuses: [200],
  },
} as const satisfies Record<string, OperationDefinition>;
