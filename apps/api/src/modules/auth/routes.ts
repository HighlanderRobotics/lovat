import type { RouteBinding } from "../../platform/routes.ts";
import { session, proof } from "../../platform/routes.ts";
import type { AuthService } from "./service.ts";
import type { SessionList } from "./sessions.ts";
import type { RateLimit } from "../../platform/rate-limit.ts";
import { fail } from "../../platform/problem.ts";

export function authRoutes(
  service: AuthService,
  sessions: SessionList,
  rate: RateLimit,
): RouteBinding[] {
  return [
    {
      operationId: "auth.createChallenge",
      authentication: "anonymous",
      async handle(context) {
        const input = context.input as Parameters<AuthService["challenge"]>[0];
        await rate.take(`challenge-ip:${context.clientAddress}`, 100, 100);
        await rate.take(`challenge-installation:${input.installationId}`, 5, 5);
        return { data: await service.challenge(input), status: 201 };
      },
    },
    {
      operationId: "auth.registerSession",
      authentication: "proof",
      maxBodyBytes: 32768,
      async handle(context) {
        const access = proof(context);
        await rate.take(
          `registration:${access.issuer}:${access.subject}`,
          5,
          5,
        );
        const result = await service.register(
          access,
          context.key,
          context.input as Parameters<AuthService["register"]>[2],
        );
        return {
          ...result,
          status: result.replayed ? 200 : 201,
          location: `/v2/app/auth/sessions/${result.data.session.id}`,
        };
      },
    },
    {
      operationId: "auth.getBootstrap",
      authentication: "session",
      queries: ["clientSchemaVersion"],
      handle(context) {
        if (
          context.query.clientSchemaVersion !== undefined &&
          context.query.clientSchemaVersion !== "2"
        )
          fail(409, "client_update_required");
        return { data: service.bootstrap(session(context)) };
      },
    },
    {
      operationId: "auth.listSessions",
      authentication: "session",
      queries: ["cursor", "limit", "status"],
      async handle(context) {
        return { data: await sessions.list(session(context), context.query) };
      },
    },
    ...(
      ["auth.revokeSession", "auth.revokeOtherSessions", "auth.logout"] as const
    ).map(
      (operationId): RouteBinding => ({
        operationId,
        authentication: "session",
        finalAuthorization: "revocation-acknowledgement",
        async handle(context) {
          // Acknowledges an installed denial; no private projection is released.
          return service.revoke(
            session(context),
            operationId,
            context.key,
            operationId === "auth.revokeSession"
              ? context.params.sessionId
              : null,
          );
        },
      }),
    ),
  ];
}
