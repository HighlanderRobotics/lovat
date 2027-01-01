import type { Static } from "@sinclair/typebox";
import {
  AccountState,
  ChallengeInput,
  RegistrationInput,
  type OperationOutput,
} from "@lovat/contracts";
import type { Database } from "../../platform/database.js";
import { json, lock, receipt, transaction } from "../../platform/database.js";
import type { AccessProof, Tokens } from "../../platform/tokens.js";
import {
  Authorizer,
  summary,
  type Authorization,
} from "../../platform/authorization.js";
import { secret, digest, hmac } from "../../platform/crypto.js";
import { fail } from "../../platform/problem.js";
import {
  legacyRole,
  normalizeRules,
  capabilities,
} from "../../platform/policy.js";

function accountState(
  profileConfirmed: boolean,
  joined: boolean,
  introComplete: boolean,
  skipped: boolean,
): Static<typeof AccountState> {
  if (!profileConfirmed) return "profileRequired";
  if (joined) return introComplete ? "ready" : "sourceIntroRequired";
  return skipped ? "ready" : "membershipRequired";
}

export class AuthService {
  constructor(
    private db: Database,
    private authorizer: Authorizer,
    private tokens: Tokens,
    private config: {
      clients: readonly string[];
      bindingKeyVersion: string;
      bindingKey: string;
      initialSeason: number;
    },
  ) {}

  async challenge(input: Static<typeof ChallengeInput>) {
    if (!this.config.clients.includes(input.clientId))
      fail(400, "invalid_client");
    const nonce = secret();
    const row = await this.db.appAuthChallenge.create({
      data: {
        clientId: input.clientId,
        installationId: input.installationId,
        nonceDigest: digest(nonce),
        expiresAt: new Date(Date.now() + 300000),
      },
    });
    return {
      challengeId: row.id,
      nonce,
      expiresAt: row.expiresAt.toISOString(),
    };
  }

  async register(
    proof: AccessProof,
    key: string,
    input: Static<typeof RegistrationInput>,
  ) {
    const prior = await this.db.appAuthChallenge.findUnique({
      where: { id: input.challengeId },
      select: { clientId: true, installationId: true, consumedAt: true },
    });
    if (
      !prior ||
      prior.clientId !== proof.clientId ||
      prior.installationId !== input.installation.id
    ) {
      fail(401, "invalid_authentication_proof");
    }
    if (
      prior.consumedAt &&
      !(await this.db.appReceipt.findUnique({
        where: {
          principalId_workspaceId_operationId_key: {
            principalId: `${proof.issuer}|${proof.subject}`,
            workspaceId: "registration",
            operationId: "auth.registerSession",
            key,
          },
        },
        select: { key: true },
      }))
    ) {
      fail(409, "challenge_consumed");
    }
    const result = await this.authorizer.mutateIdentity<{
      data: OperationOutput<"auth.registerSession">;
      replayed: boolean;
    }>(proof.issuer, proof.subject, async (tx) => {
      const scope = {
        principalId: `${proof.issuer}|${proof.subject}`,
        workspaceId: "registration",
        operationId: "auth.registerSession",
        key,
      };
      const entry = await receipt(tx, scope, {
        clientId: proof.clientId,
        input,
      });
      if (entry.previous) {
        const saved = entry.previous.result as {
          sessionId: string;
          next: Static<typeof AccountState>;
        };
        const session = await tx.appSession.findUnique({
          where: { id: saved.sessionId },
          include: { identity: true },
        });
        if (
          !session ||
          session.identity.issuer !== proof.issuer ||
          session.identity.subject !== proof.subject ||
          session.revokedAt
        )
          fail(401, "session_revoked");
        if (
          Math.min(
            session.idleExpiresAt.getTime(),
            session.absoluteExpiresAt.getTime(),
          ) <= Date.now()
        )
          fail(401, "session_expired");
        return {
          result: {
            data: {
              session: summary(session, session.id),
              sessionToken: null,
              credentialDelivery: "unavailable_on_replay" as const,
              next: saved.next,
            },
            replayed: true,
          },
          revisions: [String(session.identity.revision)],
        };
      }
      await lock(tx, `challenge:${input.challengeId}`);
      const challenge = await tx.appAuthChallenge.findUnique({
        where: { id: input.challengeId },
      });
      if (
        !challenge ||
        challenge.clientId !== proof.clientId ||
        challenge.installationId !== input.installation.id
      )
        fail(401, "invalid_authentication_proof");
      if (challenge.consumedAt) fail(409, "challenge_consumed");
      if (challenge.expiresAt.getTime() <= Date.now())
        fail(410, "challenge_expired");
      const identityProof = await this.tokens.identity(
        input.idToken,
        proof,
        challenge,
      );
      await lock(tx, `identity:${proof.issuer}:${proof.subject}`);
      let identity = await tx.appIdentity.findUnique({
        where: {
          issuer_subject: { issuer: proof.issuer, subject: proof.subject },
        },
      });
      let workspaceId: string | null = null;
      let sourceIntroCompleted = false;
      if (!identity) {
        // Only the configured issuer's exact subject maps to a legacy account.
        // Email is metadata and must never merge identities.
        const legacy = await tx.user.findUnique({
          where: { id: proof.subject },
          include: { team: { include: { team: true } } },
        });
        if (
          !legacy &&
          proof.subject.startsWith("google-oauth2|") &&
          identityProof.email
        ) {
          const conflict = await tx.user.findFirst({
            where: {
              email: { equals: identityProof.email, mode: "insensitive" },
            },
            select: { id: true },
          });
          if (conflict)
            fail(
              409,
              "account_link_required",
              "Sign in using your original Lovat login, then link Google in Settings when available.",
            );
        }
        identity = await tx.appIdentity.create({
          data: {
            issuer: proof.issuer,
            subject: proof.subject,
            legacyUserId: legacy?.id,
            displayName: legacy?.username || identityProof.displayName,
            displayNameConfirmed: Boolean(legacy?.username?.trim()),
            teamChoice: legacy?.team ? "joined" : "undecided",
            providerName: identityProof.displayName,
            email: identityProof.email,
            emailVerified: identityProof.emailVerified,
          },
        });
        if (legacy?.team) {
          const rules = normalizeRules(
            legacy.teamSourceRule,
            legacy.tournamentSourceRule,
          );
          const role = legacyRole(legacy.role);
          const workspace = await tx.appWorkspace.upsert({
            where: { legacyTeamNumber: legacy.team.number },
            create: {
              legacyTeamNumber: legacy.team.number,
              name: legacy.team.team.name,
            },
            update: {},
          });
          workspaceId = workspace.id;
          await tx.appMembership.create({
            data: {
              identityId: identity.id,
              workspaceId,
              role,
              sourceIntroCompleted: true,
            },
          });
          sourceIntroCompleted = true;
          await tx.appPreferences.create({
            data: {
              identityId: identity.id,
              workspaceId,
              season: this.config.initialSeason,
              ...rules,
            },
          });
        }
      } else {
        if (
          identity.providerName !== identityProof.displayName ||
          (identityProof.email !== undefined &&
            identity.email !== identityProof.email) ||
          identity.emailVerified !== identityProof.emailVerified
        ) {
          identity = await tx.appIdentity.update({
            where: { id: identity.id },
            data: {
              providerName: identityProof.displayName,
              email: identityProof.email,
              emailVerified: identityProof.emailVerified,
              revision: { increment: 1 },
            },
          });
        }
        const memberships = await tx.appMembership.findMany({
          where: { identityId: identity.id, state: "active" },
          orderBy: { id: "asc" },
          take: 2,
        });
        // Multiple workspaces require an explicit selection contract; do not guess.
        if (memberships.length === 1) {
          workspaceId = memberships[0].workspaceId;
          sourceIntroCompleted = memberships[0].sourceIntroCompleted;
        }
      }
      const token = secret();
      const now = new Date();
      const session = await tx.appSession.create({
        data: {
          identityId: identity.id,
          clientId: proof.clientId,
          bindingDigest: hmac(this.config.bindingKey, token),
          digestKeyVersion: this.config.bindingKeyVersion,
          installation: json(input.installation),
          activeWorkspaceId: workspaceId,
          authenticatedAt: identityProof.authenticatedAt,
          idleExpiresAt: new Date(now.getTime() + 30 * 86400000),
          absoluteExpiresAt: new Date(now.getTime() + 90 * 86400000),
        },
      });
      await tx.appAuthChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: now },
      });
      const next = accountState(
        identity.displayNameConfirmed,
        Boolean(workspaceId),
        sourceIntroCompleted,
        identity.teamChoice === "skipped",
      );
      await entry.save({ sessionId: session.id, next });
      await tx.appAudit.create({
        data: {
          actorId: identity.id,
          workspaceId,
          operationId: "auth.registerSession",
          resourceId: session.id,
          revision: 1,
        },
      });
      await tx.appOutbox.create({
        data: {
          aggregateId: session.id,
          revision: 1,
          eventType: "session.registered",
          payload: { sessionId: session.id },
        },
      });
      return {
        result: {
          data: {
            session: summary(session, session.id),
            sessionToken: `${this.config.bindingKeyVersion}.${token}`,
            credentialDelivery: "issued" as const,
            next,
          },
          replayed: false,
        },
        revisions: [String(identity.revision)],
      };
    });
    // No regular request accepts the new binding until shared state is coherent.
    if (result.data.sessionToken)
      await this.authorizer.authorize(proof, result.data.sessionToken);
    return result;
  }

  bootstrap(state: Authorization) {
    return {
      user: state.user,
      accountState: accountState(
        state.user.displayNameConfirmed,
        Boolean(state.workspace),
        state.onboarding.sourceIntroCompleted,
        state.onboarding.teamChoice === "skipped",
      ),
      onboarding: state.onboarding,
      session: state.session,
      workspace: state.workspace,
      role: state.role,
      capabilities: capabilities(state.role),
      authorizationRevision: state.revision,
      preferences: state.preferences,
      serverTime: new Date().toISOString(),
    };
  }

  async revoke(
    state: Authorization,
    operationId: string,
    key: string,
    target: string | null,
  ) {
    // Capture target IDs and intent durably before installing the deny fences.
    // An unfinished intent is resumed on retry/startup, never silently abandoned.
    const preparation = await transaction(this.db, async (tx) => {
      await this.authorizer.lockCurrent(tx, state);
      const entry = await receipt(
        tx,
        {
          principalId: state.identityId,
          workspaceId: "sessions",
          operationId,
          key,
        },
        { target },
      );
      if (entry.previous)
        return {
          saved: entry.previous.result as {
            intentId: string;
            sessionIds: string[];
          },
          replayed: true,
        };
      let sessions;
      if (operationId === "auth.revokeOtherSessions") {
        sessions = await tx.appSession.findMany({
          where: {
            identityId: state.identityId,
            id: { not: state.sessionId },
            revokedAt: null,
          },
          select: { id: true },
          take: 101,
        });
        if (sessions.length > 100) fail(503, "projection_too_large");
      } else {
        const session = await tx.appSession.findFirst({
          where: {
            id: target ?? state.sessionId,
            identityId: state.identityId,
          },
          select: { id: true },
        });
        if (!session) fail(404, "resource_not_found");
        sessions = [session];
      }
      const intent = await tx.appAuthorizationIntent.create({
        data: {
          principalId: state.identityId,
          sessionIds: sessions.map((session) => session.id),
        },
      });
      const saved = { intentId: intent.id, sessionIds: intent.sessionIds };
      await entry.save(saved);
      return { saved, replayed: false };
    });
    await this.finishRevocation(preparation.saved.intentId);
    return {
      data:
        operationId === "auth.revokeOtherSessions"
          ? {
              revokedCount: preparation.saved.sessionIds.length,
              providerRevocation: "unsupported" as const,
            }
          : {
              localRevoked: true as const,
              providerRevocation: "unsupported" as const,
            },
      replayed: preparation.replayed,
    };
  }

  async finishRevocation(intentId: string) {
    const intent = await this.db.appAuthorizationIntent.findUnique({
      where: { id: intentId },
    });
    if (!intent) fail(503, "authorization_state_unavailable");
    await this.authorizer.fence(intent.id, intent.sessionIds);
    if (intent.state !== "complete")
      await transaction(this.db, async (tx) => {
        await lock(tx, `intent:${intent.id}`);
        const current = await tx.appAuthorizationIntent.findUniqueOrThrow({
          where: { id: intent.id },
        });
        if (current.state === "complete") return;
        // Row updates take exclusive locks, ordering against accepted protected writes.
        await tx.appSession.updateMany({
          where: {
            id: { in: intent.sessionIds },
            identityId: intent.principalId,
            revokedAt: null,
          },
          data: { revokedAt: new Date(), revision: { increment: 1 } },
        });
        await tx.appOutbox.create({
          data: {
            aggregateId: intent.id,
            revision: 1,
            eventType: "session.revoked",
            payload: { sessionIds: intent.sessionIds },
          },
        });
        await tx.appAuthorizationIntent.update({
          where: { id: intent.id },
          data: { state: "complete", completedAt: new Date() },
        });
        const revoked = await tx.appSession.findMany({
          where: {
            id: { in: intent.sessionIds },
            identityId: intent.principalId,
          },
          select: { id: true, revision: true },
        });
        await tx.appAudit.createMany({
          data: revoked.map((session) => ({
            actorId: intent.principalId,
            operationId: "auth.revokeSession",
            resourceId: session.id,
            revision: session.revision,
          })),
        });
      });
    const sessions = await this.db.appSession.findMany({
      where: {
        id: { in: intent.sessionIds },
        identityId: intent.principalId,
        revokedAt: { not: null },
      },
      select: { id: true, absoluteExpiresAt: true },
    });
    await this.authorizer.completeFence(intent.id, sessions);
  }

  async reconcile() {
    const intents = await this.db.appAuthorizationIntent.findMany({
      where: { state: { not: "complete" } },
      orderBy: { createdAt: "asc" },
      take: 100,
    });
    for (const intent of intents) await this.finishRevocation(intent.id);
    return intents.length;
  }
}
