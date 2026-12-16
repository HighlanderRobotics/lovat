import type { OperationInput, OperationOutput } from "@lovat/contracts";
import type { Authorizer } from "../../platform/authorization.js";
import { equal, hmac } from "../../platform/crypto.js";
import { receipt } from "../../platform/database.js";
import { fail } from "../../platform/problem.js";
import type { RateLimit } from "../../platform/rate-limit.js";
import {
  session,
  type RouteBinding,
  type RouteResult,
} from "../../platform/routes.js";

type JoinResult = OperationOutput<"onboarding.join">;

export function joinTeam(
  authorizer: Authorizer,
  rate: RateLimit,
  revisionKey: string,
  initialSeason: number,
): RouteBinding {
  return {
    operationId: "onboarding.join",
    authentication: "session",
    finalAuthorization: "refresh",
    maxBodyBytes: 2048,
    async handle(context) {
      const state = session(context);
      if (!state.user.displayNameConfirmed || !state.user.emailVerified) {
        fail(403, "account_ineligible");
      }
      const { teamId, code } =
        context.input as OperationInput<"onboarding.join">;
      const normalized = code.trim().toUpperCase();
      if (!/^[A-Z0-9]{1,64}$/.test(normalized)) fail(403, "invalid_team_code");
      await rate.take("join-person:" + state.identityId, 6, 3);
      await rate.take("join-team:" + teamId, 40, 30);
      await rate.take("join-ip:" + context.clientAddress, 80, 80);

      return authorizer.mutateIdentity<RouteResult>(
        state.issuer,
        state.subject,
        async (tx) => {
          await authorizer.lockCurrent(tx, state);
          const mapping = await tx.appResourceMapping.findUnique({
            where: { id: teamId },
          });
          if (mapping?.kind !== "team") fail(403, "invalid_team_code");
          const number = Number(mapping.legacyKey);
          if (
            !Number.isSafeInteger(number) ||
            number < 1 ||
            number > 2147483647
          ) {
            fail(403, "invalid_team_code");
          }
          await tx.$queryRaw`SELECT "number" FROM "RegisteredTeam" WHERE "number" = ${number} FOR SHARE`;
          const registration = await tx.registeredTeam.findUnique({
            where: { number },
            select: {
              code: true,
              teamApproved: true,
              emailVerified: true,
              team: { select: { name: true } },
            },
          });
          const codeDigest = hmac(revisionKey, normalized);
          if (
            !registration ||
            !equal(
              codeDigest,
              hmac(revisionKey, registration.code.toUpperCase()),
            )
          ) {
            fail(403, "invalid_team_code");
          }
          if (!registration.teamApproved || !registration.emailVerified)
            fail(409, "team_not_joinable");

          const current = await tx.appMembership.findMany({
            where: { identityId: state.identityId, state: "active" },
            include: { workspace: { select: { legacyTeamNumber: true } } },
            take: 2,
          });
          if (
            current.length > 1 ||
            (current[0] && current[0].workspace.legacyTeamNumber !== number)
          ) {
            fail(409, "membership_conflict");
          }
          const entry = await receipt(
            tx,
            {
              principalId: state.identityId,
              workspaceId: "onboarding",
              operationId: "onboarding.join",
              key: context.key,
            },
            { teamId, codeDigest },
          );
          if (entry.previous && !current[0]) fail(403, "account_ineligible");

          const workspace = current[0]
            ? { id: current[0].workspaceId }
            : await tx.appWorkspace.upsert({
                where: { legacyTeamNumber: number },
                update: {},
                create: {
                  legacyTeamNumber: number,
                  name: registration.team.name,
                },
                select: { id: true },
              });
          const oldMembership =
            current[0] ??
            (await tx.appMembership.findUnique({
              where: {
                identityId_workspaceId: {
                  identityId: state.identityId,
                  workspaceId: workspace.id,
                },
              },
            }));
          if (oldMembership && oldMembership.state !== "active")
            fail(403, "account_ineligible");
          const membership =
            oldMembership ??
            (await tx.appMembership.create({
              data: {
                identityId: state.identityId,
                workspaceId: workspace.id,
                role: "member",
              },
            }));
          if (membership.role !== "member" && membership.role !== "admin") {
            fail(503, "authorization_state_unavailable");
          }
          const data: JoinResult = {
            workspaceId: workspace.id,
            membershipId: membership.id,
            role: membership.role,
            next: membership.sourceIntroCompleted
              ? "ready"
              : "sourceIntroRequired",
          };
          let revision = Number(state.identityRevision);
          if (!oldMembership || !state.workspace) {
            await tx.appPreferences.upsert({
              where: {
                identityId_workspaceId: {
                  identityId: state.identityId,
                  workspaceId: workspace.id,
                },
              },
              create: {
                identityId: state.identityId,
                workspaceId: workspace.id,
                season: initialSeason,
              },
              update: {},
            });
            await tx.appSession.updateMany({
              where: {
                identityId: state.identityId,
                revokedAt: null,
                activeWorkspaceId: null,
              },
              data: {
                activeWorkspaceId: workspace.id,
                revision: { increment: 1 },
              },
            });
            const identity = await tx.appIdentity.update({
              where: { id: state.identityId },
              data: { teamChoice: "joined", revision: { increment: 1 } },
            });
            revision = identity.revision;
            await tx.appAudit.create({
              data: {
                actorId: state.identityId,
                workspaceId: workspace.id,
                operationId: "onboarding.join",
                resourceId: membership.id,
                revision,
              },
            });
          }
          if (!entry.previous) await entry.save(data);
          return {
            result: { data, replayed: Boolean(entry.previous) },
            revisions: [String(revision)],
          };
        },
      );
    },
  };
}
