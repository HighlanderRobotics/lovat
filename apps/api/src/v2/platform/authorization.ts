import type { Redis } from "ioredis";
import type {
  AppSession,
  AppPreferences,
  AppIdentity,
  AppWorkspace,
  AppMembership,
} from "@lovat/db";
import type {
  SessionSummary,
  Preferences,
  Onboarding,
  TeamChoice,
} from "@lovat/contracts";
import type { Static } from "@sinclair/typebox";
import { analysisRevisionTransactions } from "@lovat/db/analysisRevisions";
import {
  createRevisionCache,
  createScopedMutations,
  createScopedResults,
  durableRevision,
} from "@lovat/api/scopedCache";
import type { Database, Transaction } from "./database.js";
import type { AccessProof } from "./tokens.js";
import { digest, hmac } from "./crypto.js";
import { fail, AppProblem } from "./problem.js";
import { normalizeRules } from "./policy.js";

export type SessionRow = AppSession & {
  identity: AppIdentity & {
    memberships: (AppMembership & { workspace: AppWorkspace })[];
    preferences: AppPreferences[];
  };
};
export type Authorization = {
  sessionId: string;
  pilotManaged?: boolean;
  identityId: string;
  issuer: string;
  subject: string;
  clientId: string;
  bindingDigest: string;
  generation: string;
  cacheTrust: string;
  revision: string;
  identityRevision: string;
  leaseUntil: number;
  user: {
    id: string;
    displayName: string;
    displayNameConfirmed: boolean;
    emailVerified: boolean;
  };
  email: string | null;
  identityUpdatedAt: string;
  onboarding: Static<typeof Onboarding>;
  session: SessionSummary;
  workspace: { id: string; name: string; teamNumber: number } | null;
  role: "admin" | "member" | null;
  preferences: Preferences | null;
};

const generationScript = `string.match(redis.call("INFO", "server"), "run_id:([0-9a-f]+)")`;
const validateAuthorization = `
  if ${generationScript} ~= ARGV[1] then return "generation" end
  if redis.call("GET", KEYS[4]) ~= ARGV[2] then return "generation" end
  if redis.call("GET", KEYS[1]) then return "revoked" end
  if redis.call("GET", KEYS[2]) or redis.call("GET", KEYS[3]) then return "pending" end
  return "current"
`;

export function summary(row: AppSession, current: string): SessionSummary {
  return {
    id: row.id,
    installation: row.installation as SessionSummary["installation"],
    createdAt: row.createdAt.toISOString(),
    authenticatedAt: row.authenticatedAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    idleExpiresAt: row.idleExpiresAt.toISOString(),
    absoluteExpiresAt: row.absoluteExpiresAt.toISOString(),
    current: row.id === current,
    status: row.revokedAt
      ? "revoked"
      : Math.min(
            row.idleExpiresAt.getTime(),
            row.absoluteExpiresAt.getTime(),
          ) <= Date.now()
        ? "expired"
        : "active",
  };
}

export function projectPreferences(row: AppPreferences): Preferences {
  return {
    season: row.season,
    currentEventId: row.currentEventId,
    ...normalizeRules(row.teamSourceRule, row.tournamentSourceRule),
    revision: String(row.revision),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class Authorizer {
  private hydration = new Map<string, Promise<Authorization>>();
  private revisions;
  readonly mutations;
  readonly results;
  constructor(
    private db: Database,
    private redis: Redis,
    private config: { namespace: string; bindingKeys: Record<string, string> },
  ) {
    this.revisions = createRevisionCache(
      (script, keys, args) => redis.eval(script, keys.length, ...keys, ...args),
      config.namespace + ":scoped:",
    );
    this.results = createScopedResults(this.revisions);
    this.mutations = createScopedMutations(
      this.revisions,
      analysisRevisionTransactions(db),
      () => crypto.randomUUID(),
    );
  }
  key(suffix: string) {
    return `${this.config.namespace}:${suffix}`;
  }

  async available<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if (error instanceof AppProblem) throw error;
      return fail(503, "authorization_state_unavailable");
    }
  }

  async authorize(
    proof: AccessProof,
    binding: string,
    onCacheStatus?: (hit: boolean) => void,
  ): Promise<Authorization> {
    const [version, token, extra] = binding.split(".");
    if (
      extra !== undefined ||
      !token ||
      token.length !== 43 ||
      !this.config.bindingKeys[version]
    )
      fail(401, "invalid_session");
    const bindingDigest = hmac(this.config.bindingKeys[version], token);
    return this.available(async () => {
      let state: Authorization;
      const serialized = await this.redis.get(
        this.key(`binding:${bindingDigest}`),
      );
      if (serialized) {
        state = JSON.parse(serialized);
      } else {
        let pending = this.hydration.get(bindingDigest);
        if (!pending) {
          if (this.hydration.size >= 64)
            fail(503, "authorization_state_unavailable");
          pending = this.hydrate(bindingDigest);
          this.hydration.set(bindingDigest, pending);
        }
        try {
          state = await pending;
        } finally {
          if (this.hydration.get(bindingDigest) === pending)
            this.hydration.delete(bindingDigest);
        }
      }
      const assertProof = (candidate: Authorization) => {
        if (
          candidate.issuer !== proof.issuer ||
          candidate.subject !== proof.subject ||
          candidate.clientId !== proof.clientId
        )
          fail(401, "invalid_session");
      };
      assertProof(state);
      try {
        await this.assertCurrent(state);
        onCacheStatus?.(Boolean(serialized));
      } catch (error) {
        if (
          !(error instanceof AppProblem) ||
          error.code !== "revision_not_available"
        )
          throw error;
        await this.redis.del(this.key(`binding:${bindingDigest}`));
        state = await this.hydrate(bindingDigest);
        assertProof(state);
        await this.reconcileMissingScopes(state);
        await this.assertCurrent(state);
        onCacheStatus?.(false);
      }
      return state;
    });
  }

  private async hydrate(bindingDigest: string): Promise<Authorization> {
    const stamp = await this.redis.eval(
      `redis.call("SET", KEYS[1], ARGV[1], "NX")
       return {${generationScript}, redis.call("GET", KEYS[1])}`,
      1,
      this.key("cache-trust"),
      crypto.randomUUID(),
    );
    if (
      !Array.isArray(stamp) ||
      stamp.length !== 2 ||
      stamp.some((value) => typeof value !== "string" || !value)
    )
      fail(503, "authorization_state_unavailable");
    const [generation, cacheTrust] = stamp as [string, string];
    const row = await this.db.appSession.findUnique({
      where: { bindingDigest },
      include: {
        identity: {
          include: {
            memberships: { include: { workspace: true } },
            preferences: true,
          },
        },
      },
    });
    if (!row) fail(401, "invalid_session");
    if (row.revokedAt) fail(401, "session_revoked");
    if (
      Math.min(row.idleExpiresAt.getTime(), row.absoluteExpiresAt.getTime()) <=
      Date.now()
    )
      fail(401, "session_expired");
    const intent = await this.db.appAuthorizationIntent.findFirst({
      where: { sessionIds: { has: row.id }, state: { not: "complete" } },
      select: { id: true },
    });
    if (intent) fail(503, "authorization_state_unavailable");
    const membership = row.identity.memberships.find(
      (item) =>
        item.workspaceId === row.activeWorkspaceId && item.state === "active",
    );
    if (row.activeWorkspaceId && !membership) fail(403, "permission_denied");
    if (membership && !["admin", "member"].includes(membership.role))
      fail(503, "authorization_state_unavailable");
    const preference = membership
      ? row.identity.preferences.find(
          (item) => item.workspaceId === membership.workspaceId,
        )
      : null;
    if (membership && !preference) fail(503, "source_preferences_unavailable");
    const pilot = row.identity.legacyUserId
      ? await this.db.user.findUnique({
          where: { id: row.identity.legacyUserId },
          select: {
            teamSwitchRevision: true,
            teamNumber: true,
            teamSwitchGrants: { select: { teamNumber: true } },
          },
        })
      : null;
    const pilotManaged = Boolean(
      pilot &&
      (pilot.teamSwitchRevision > 0 || pilot.teamSwitchGrants.length > 0),
    );
    if (
      pilotManaged &&
      pilot?.teamNumber !== (membership?.workspace.legacyTeamNumber ?? null)
    )
      fail(401, "session_revoked");
    const state: Authorization = {
      ...(pilotManaged ? { pilotManaged: true } : {}),
      sessionId: row.id,
      identityId: row.identityId,
      issuer: row.identity.issuer,
      subject: row.identity.subject,
      clientId: row.clientId,
      bindingDigest,
      generation,
      cacheTrust,
      revision: `${row.revision}_${membership?.workspace.authorizationRevision ?? 0}_${membership?.revision ?? 0}_${row.identity.revision}`,
      identityRevision: String(row.identity.revision),
      leaseUntil: Math.min(
        Date.now() + 5000,
        row.idleExpiresAt.getTime(),
        row.absoluteExpiresAt.getTime(),
      ),
      user: {
        id: row.identityId,
        displayName: row.identity.displayName,
        displayNameConfirmed: row.identity.displayNameConfirmed,
        emailVerified: row.identity.emailVerified,
      },
      email: row.identity.email,
      identityUpdatedAt: row.identity.updatedAt.toISOString(),
      onboarding: {
        teamChoice: row.identity.teamChoice as Static<typeof TeamChoice>,
        pendingClaimId: null,
        sourceIntroCompleted: membership?.sourceIntroCompleted ?? false,
      },
      session: summary(row, row.id),
      workspace: membership
        ? {
            id: membership.workspaceId,
            name: membership.workspace.name,
            teamNumber: membership.workspace.legacyTeamNumber,
          }
        : null,
      role: membership ? (membership.role as "admin" | "member") : null,
      preferences: preference ? projectPreferences(preference) : null,
    };
    // Last-seen writes are coalesced by the durable timestamp, not process-local state.
    if (Date.now() - row.lastSeenAt.getTime() >= 60000) {
      await this.db.appSession.updateMany({
        where: {
          id: row.id,
          lastSeenAt: { lte: new Date(Date.now() - 60000) },
          revokedAt: null,
        },
        data: {
          lastSeenAt: new Date(),
          idleExpiresAt: new Date(
            Math.min(
              Date.now() + 30 * 86400000,
              row.absoluteExpiresAt.getTime(),
            ),
          ),
        },
      });
    }
    await this.redis.set(
      this.key(`binding:${bindingDigest}`),
      JSON.stringify(state),
      "PX",
      Math.max(1, state.leaseUntil - Date.now()),
    );
    return state;
  }

  async assertCurrent(state: Authorization, checkPreferences = true) {
    return this.available(async () => {
      if (state.pilotManaged) {
        const current = await this.db.appSession.findUnique({
          where: { id: state.sessionId },
          select: { revokedAt: true, activeWorkspaceId: true },
        });
        if (
          !current ||
          current.revokedAt ||
          current.activeWorkspaceId !== (state.workspace?.id ?? null)
        )
          fail(401, "session_revoked");
      }
      if (state.leaseUntil <= Date.now()) fail(503, "revision_not_available");
      if (checkPreferences && !(await this.revisionsCurrent(state)))
        fail(503, "revision_not_available");
      const result = await this.redis.eval(
        validateAuthorization,
        4,
        this.key(`fence:session:${state.sessionId}`),
        this.key(`fence:identity:${state.identityId}`),
        this.key(`fence:workspace:${state.workspace?.id ?? "none"}`),
        this.key("cache-trust"),
        state.generation ?? "",
        state.cacheTrust ?? "",
      );
      if (result === "revoked") fail(401, "session_revoked");
      if (result === "generation") fail(503, "revision_not_available");
      if (result !== "current") fail(503, "authorization_state_unavailable");
    });
  }

  async lockCurrent(tx: Transaction, state: Authorization) {
    await tx.$queryRaw`SELECT "id" FROM "AppSession" WHERE "id" = ${state.sessionId} FOR SHARE`;
    if (state.workspace)
      await tx.$queryRaw`SELECT "id" FROM "AppWorkspace" WHERE "id" = ${state.workspace.id} FOR SHARE`;
    const session = await tx.appSession.findUnique({
      where: { id: state.sessionId },
      include: { identity: { select: { revision: true } } },
    });
    if (!session || session.revokedAt) fail(401, "session_revoked");
    if (String(session.identity.revision) !== state.identityRevision)
      fail(409, "authorization_changed");
    if (
      Math.min(
        session.idleExpiresAt.getTime(),
        session.absoluteExpiresAt.getTime(),
      ) <= Date.now()
    )
      fail(401, "session_expired");
    if (state.workspace) {
      const membership = await tx.appMembership.findUnique({
        where: {
          identityId_workspaceId: {
            identityId: state.identityId,
            workspaceId: state.workspace.id,
          },
        },
        include: { workspace: true, identity: true },
      });
      const revision = `${session.revision}_${membership?.workspace.authorizationRevision ?? 0}_${membership?.revision ?? 0}_${membership?.identity.revision ?? 0}`;
      if (
        !membership ||
        membership.state !== "active" ||
        membership.role !== state.role ||
        state.revision !== revision
      )
        fail(403, "permission_denied");
    }
    await this.assertCurrent(state, false);
  }

  async ensureResultScope(scope: string) {
    if (!(await this.revisions.snapshot([scope])))
      await this.mutations.reconcile([scope], async () => ["0"]);
  }

  preferenceScope(identityId: string, workspaceId: string) {
    return `preferences:${identityId}:${workspaceId}`;
  }

  identityScope(issuer: string, subject: string) {
    return "identity:" + digest(JSON.stringify([issuer, subject]));
  }

  async mutateIdentity<T>(
    issuer: string,
    subject: string,
    change: (
      tx: Transaction,
    ) => Promise<{ result: T; revisions: readonly string[] }>,
  ) {
    return this.mutateIdentities([{ issuer, subject }], (tx) => change(tx));
  }

  async mutateIdentities<T>(
    identities: readonly { issuer: string; subject: string }[],
    change: (
      tx: Transaction,
      orderedScopes: readonly string[],
    ) => Promise<{ result: T; revisions: readonly string[] }>,
  ) {
    const scopes = identities.map(({ issuer, subject }) =>
      this.identityScope(issuer, subject),
    );
    try {
      return await this.mutations.mutate(scopes, change);
    } catch (error) {
      await this.mutations
        .reconcile(scopes, async (tx, ordered) => {
          const rows = await tx.appIdentity.findMany({
            where: { OR: [...identities] },
            select: { issuer: true, subject: true, revision: true },
          });
          const revisions = new Map(
            rows.map((row) => [
              this.identityScope(row.issuer, row.subject),
              String(row.revision),
            ]),
          );
          return ordered.map((scope) => revisions.get(scope) ?? "0");
        })
        .catch(() => {
          // Durable state repairs a fenced cache after recovery.
        });
      throw error;
    }
  }

  private async revisionsCurrent(state: Authorization) {
    const scopes = [this.identityScope(state.issuer, state.subject)];
    if (state.workspace && state.preferences)
      scopes.push(this.preferenceScope(state.identityId, state.workspace.id));
    const snapshot = await this.revisions.snapshot(scopes);
    return Boolean(
      snapshot &&
      durableRevision(snapshot, 0) === state.identityRevision &&
      (scopes.length === 1 ||
        durableRevision(snapshot, 1) === state.preferences?.revision),
    );
  }

  private async reconcileMissingScopes(state: Authorization) {
    const identity = this.identityScope(state.issuer, state.subject);
    const workspaceId = state.workspace?.id;
    const preference =
      workspaceId && this.preferenceScope(state.identityId, workspaceId);
    if (!(await this.revisions.snapshot([identity]))) {
      await this.mutations.reconcile([identity], async (tx) => {
        const row = await tx.appIdentity.findUniqueOrThrow({
          where: { id: state.identityId },
          select: { revision: true },
        });
        return [String(row.revision)];
      });
    }
    if (preference && !(await this.revisions.snapshot([preference]))) {
      await this.mutations.reconcile([preference], async (tx) => {
        const row = await tx.appPreferences.findUniqueOrThrow({
          where: {
            identityId_workspaceId: {
              identityId: state.identityId,
              workspaceId,
            },
          },
          select: { revision: true },
        });
        return [String(row.revision)];
      });
    }
  }

  async fence(intentId: string, sessionIds: string[]) {
    await this.available(async () => {
      const pipeline = this.redis.pipeline();
      for (const id of sessionIds) {
        // A permanent denial cannot expire into authorization after a crash.
        pipeline.set(this.key(`fence:session:${id}`), intentId, "NX");
      }
      const results = await pipeline.exec();
      if (results?.some(([error]) => error))
        fail(503, "authorization_state_unavailable");
    });
  }

  async completeFence(
    intentId: string,
    sessions: { id: string; absoluteExpiresAt: Date }[],
  ) {
    await this.available(async () => {
      const pipeline = this.redis.pipeline();
      for (const session of sessions) {
        // Only committed revocations receive a retention bound. Every path also
        // rejects the immutable absolute session expiry. Pending fences never
        // expire, and an older intent cannot alter a newer fence.
        pipeline.eval(
          "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('PEXPIREAT',KEYS[1],ARGV[2]) end return 0",
          1,
          this.key(`fence:session:${session.id}`),
          intentId,
          session.absoluteExpiresAt.getTime() + 30000,
        );
      }
      const results = await pipeline.exec();
      if (results?.some(([error]) => error))
        fail(503, "authorization_state_unavailable");
    });
  }
}
