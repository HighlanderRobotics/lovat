import type { Authorizer } from "../../platform/authorization.js";
import { receipt } from "../../platform/database.js";
import { fail } from "../../platform/problem.js";
import {
  session,
  type RouteBinding,
  type RouteResult,
} from "../../platform/routes.js";

export function onboardingRoutes(authorizer: Authorizer): RouteBinding[] {
  return (["onboarding.skipTeam", "onboarding.complete"] as const).map(
    (operationId): RouteBinding => ({
      operationId,
      authentication: "session",
      finalAuthorization: "refresh",
      maxBodyBytes: 2048,
      handle(context) {
        const state = session(context);
        const skip = operationId === "onboarding.skipTeam";
        if (!state.user.displayNameConfirmed || (!skip && !state.workspace)) {
          fail(403, "account_ineligible");
        }
        if (skip && state.workspace) fail(409, "membership_conflict");

        const workspaceId = state.workspace?.id;
        return authorizer.mutateIdentity<RouteResult>(
          state.issuer,
          state.subject,
          async (tx) => {
            await authorizer.lockCurrent(tx, state);
            const entry = await receipt(
              tx,
              {
                principalId: state.identityId,
                workspaceId: workspaceId ?? "onboarding",
                operationId,
                key: context.key,
              },
              {},
            );
            if (entry.previous) {
              return {
                result: { data: entry.previous.result, replayed: true },
                revisions: [state.identityRevision],
              };
            }

            let revision = Number(state.identityRevision);
            const data = skip
              ? {
                  next: "ready",
                  workspace: null,
                  role: null,
                  pendingClaimId: null,
                }
              : { next: "ready" };
            if (skip) {
              const membership = await tx.appMembership.findFirst({
                where: { identityId: state.identityId, state: "active" },
                select: { id: true },
              });
              if (membership) fail(409, "membership_conflict");
            } else if (!state.preferences) {
              fail(503, "source_preferences_unavailable");
            }
            if (
              skip
                ? state.onboarding.teamChoice !== "skipped"
                : !state.onboarding.sourceIntroCompleted
            ) {
              if (!skip) {
                await tx.appMembership.update({
                  where: {
                    identityId_workspaceId: {
                      identityId: state.identityId,
                      workspaceId: workspaceId!,
                    },
                  },
                  data: {
                    sourceIntroCompleted: true,
                    revision: { increment: 1 },
                  },
                });
              }
              const changed = await tx.appIdentity.update({
                where: { id: state.identityId },
                data: {
                  ...(skip && { teamChoice: "skipped" }),
                  revision: { increment: 1 },
                },
              });
              revision = changed.revision;
              await tx.appAudit.create({
                data: {
                  actorId: state.identityId,
                  workspaceId,
                  operationId,
                  resourceId: state.identityId,
                  revision,
                },
              });
            }
            await entry.save(data);
            return {
              result: { data, replayed: false },
              revisions: [String(revision)],
            };
          },
        );
      },
    }),
  );
}
