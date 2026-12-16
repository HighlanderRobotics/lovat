import type { OperationInput } from "@lovat/contracts";
import { z } from "zod";
import { enqueue } from "../../../domain/effects.js";
import type { Authorizer } from "../../platform/authorization.js";
import {
  receipt,
  transaction,
  type Database,
} from "../../platform/database.js";
import { AppProblem, fail } from "../../platform/problem.js";
import type { RateLimit } from "../../platform/rate-limit.js";
import { session, type RouteBinding } from "../../platform/routes.js";

export function requestTeamCode(
  db: Database,
  authorizer: Authorizer,
  rate: RateLimit,
): RouteBinding {
  const data = { status: "accepted" } as const;
  return {
    operationId: "onboarding.requestCode",
    authentication: "session",
    maxBodyBytes: 2048,
    async handle(context) {
      const state = session(context);
      if (
        !state.user.displayNameConfirmed ||
        !state.user.emailVerified ||
        state.workspace
      )
        fail(403, "account_ineligible");
      const { teamId } =
        context.input as OperationInput<"onboarding.requestCode">;
      return transaction(db, async (tx) => {
        await authorizer.lockCurrent(tx, state);
        const entry = await receipt(
          tx,
          {
            principalId: state.identityId,
            workspaceId: "onboarding",
            operationId: "onboarding.requestCode",
            key: context.key,
          },
          { teamId },
        );
        if (entry.previous) {
          return {
            data,
            status: 202,
            replayed: true,
            generatedAt: (entry.previous.result as { generatedAt: string })
              .generatedAt,
          };
        }
        const generatedAt = new Date().toISOString();
        await rate.take("code-request:person:" + state.identityId, 3, 3 / 60);
        await rate.take("code-request:team:" + teamId, 10, 10 / 60);
        const mapping = await tx.appResourceMapping.findUnique({
          where: { id: teamId },
          select: { kind: true, legacyKey: true },
        });
        if (mapping?.kind === "team") {
          const teamNumber = Number(mapping.legacyKey);
          const registration = await tx.registeredTeam.findUnique({
            where: { number: teamNumber },
            select: { email: true, teamApproved: true, emailVerified: true },
          });
          if (registration?.teamApproved && registration.emailVerified) {
            const contact = z
              .email()
              .safeParse(registration.email.trim().toLowerCase());
            if (contact.success) {
              let rateLimited = false;
              try {
                await rate.take(
                  "code-request:contact:" + contact.data,
                  10,
                  10 / 60,
                );
              } catch (error) {
                if (!(error instanceof AppProblem) || error.status !== 429)
                  throw error;
                rateLimited = true;
              }
              if (!rateLimited)
                await enqueue(tx, "app-code-request:" + crypto.randomUUID(), {
                  kind: "email.team-code-request",
                  teamNumber,
                  expectedContact: contact.data,
                  requestedAt: generatedAt,
                });
            }
          }
        }
        await entry.save({ generatedAt });
        return { data, status: 202, generatedAt };
      });
    },
  };
}
