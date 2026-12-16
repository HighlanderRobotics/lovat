import type { OperationInput, OperationOutput } from "@lovat/contracts";
import type {
  Authorization,
  Authorizer,
} from "../../platform/authorization.js";
import { receipt } from "../../platform/database.js";
import { etag, representation } from "../../platform/http.js";
import { capabilities } from "../../platform/policy.js";
import { fail } from "../../platform/problem.js";
import {
  session,
  type RouteBinding,
  type RouteResult,
} from "../../platform/routes.js";

type Profile = OperationOutput<"profile.get">;

function profile(state: Authorization): Profile {
  return {
    userId: state.identityId,
    displayName: state.user.displayName,
    displayNameConfirmed: state.user.displayNameConfirmed,
    email: state.email,
    avatarMediaId: null,
    membershipSummary:
      state.workspace && state.role
        ? {
            workspaceId: state.workspace.id,
            name: state.workspace.name,
            teamNumber: state.workspace.teamNumber,
            role: state.role,
          }
        : null,
    capabilities: capabilities(state.role),
    revision: state.identityRevision,
    updatedAt: state.identityUpdatedAt,
  };
}

export function profileRoutes(authorizer: Authorizer): RouteBinding[] {
  return [
    {
      operationId: "profile.get",
      authentication: "session",
      validator: true,
      handle(context) {
        const data = profile(session(context));
        return { data, generatedAt: data.updatedAt };
      },
    },
    {
      operationId: "profile.update",
      authentication: "session",
      validator: true,
      finalAuthorization: "refresh",
      maxBodyBytes: 4096,
      async handle(context) {
        const state = session(context);
        const input = context.input as OperationInput<"profile.update">;
        const displayName = input.displayName.normalize("NFC").trim();
        if (
          !displayName ||
          [...displayName].length > 80 ||
          /\p{Cc}/u.test(displayName)
        ) {
          fail(422, "invalid_display_name");
        }
        const expected = context.request.headers.get("if-match");
        if (!expected) fail(428, "precondition_required");
        if (!/^"[A-Za-z0-9_-]{43}"$/.test(expected))
          fail(400, "invalid_validator");

        return authorizer.mutateIdentity<RouteResult>(
          state.issuer,
          state.subject,
          async (tx) => {
            await authorizer.lockCurrent(tx, state);
            const entry = await receipt(
              tx,
              {
                principalId: state.identityId,
                workspaceId: "profile",
                operationId: "profile.update",
                key: context.key,
              },
              { displayName, expected },
            );
            if (entry.previous) {
              const data = entry.previous.result as unknown as Profile;
              return {
                result: { data, generatedAt: data.updatedAt, replayed: true },
                revisions: [state.identityRevision],
              };
            }

            const current = profile(state);
            if (expected !== etag(representation(current, current.updatedAt))) {
              fail(412, "revision_conflict");
            }
            let data = current;
            if (
              !current.displayNameConfirmed ||
              current.displayName !== displayName
            ) {
              const row = await tx.appIdentity.update({
                where: { id: state.identityId },
                data: {
                  displayName,
                  displayNameConfirmed: true,
                  revision: { increment: 1 },
                },
              });
              await tx.appAudit.create({
                data: {
                  actorId: state.identityId,
                  operationId: "profile.update",
                  resourceId: state.identityId,
                  revision: row.revision,
                },
              });
              data = {
                ...current,
                displayName,
                displayNameConfirmed: true,
                revision: String(row.revision),
                updatedAt: row.updatedAt.toISOString(),
              };
            }
            await entry.save(data);
            return {
              result: { data, generatedAt: data.updatedAt, replayed: false },
              revisions: [data.revision],
            };
          },
        );
      },
    },
  ];
}
