import type Redis from "ioredis";
import type {
  AppSession,
  AppPreferences,
  AppIdentity,
  AppWorkspace,
  AppMembership,
} from "@lovat/db";
import type { SessionSummary, Preferences } from "@lovat/contracts";
import type { Database, Transaction } from "./database.ts";
import type { AccessProof } from "./tokens.ts";
import { hmac } from "./crypto.ts";
import { fail, AppProblem } from "./problem.ts";
import { normalizeRules } from "./policy.ts";

export type SessionRow = AppSession & {
  identity: AppIdentity & {
    memberships: (AppMembership & { workspace: AppWorkspace })[];
    preferences: AppPreferences[];
  };
};
export type Authorization = {
  sessionId: string;
  identityId: string;
  issuer: string;
  subject: string;
  clientId: string;
  bindingDigest: string;
  revision: string;
  leaseUntil: number;
  user: { id: string; displayName: string; emailVerified: boolean };
  session: SessionSummary;
  workspace: { id: string; name: string; teamNumber: number } | null;
  role: "admin" | "member" | null;
  preferences: Preferences | null;
};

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
  constructor(
    private db: Database,
    private redis: Redis,
    private config: { namespace: string; bindingKeys: Record<string, string> },
  ) {}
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

  async authorize(proof: AccessProof, binding: string): Promise<Authorization> {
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
      if (
        state.issuer !== proof.issuer ||
        state.subject !== proof.subject ||
        state.clientId !== proof.clientId
      )
        fail(401, "invalid_session");
      try {
        await this.assertCurrent(state);
      } catch (error) {
        if (
          !(error instanceof AppProblem) ||
          error.code !== "revision_not_available"
        )
          throw error;
        await this.redis.del(this.key(`binding:${bindingDigest}`));
        state = await this.hydrate(bindingDigest);
        await this.assertCurrent(state);
      }
      return state;
    });
  }

  private async hydrate(bindingDigest: string): Promise<Authorization> {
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
    const state: Authorization = {
      sessionId: row.id,
      identityId: row.identityId,
      issuer: row.identity.issuer,
      subject: row.identity.subject,
      clientId: row.clientId,
      bindingDigest,
      revision: `${row.revision}_${membership?.workspace.authorizationRevision ?? 0}_${membership?.revision ?? 0}_${row.identity.revision}`,
      leaseUntil: Math.min(
        Date.now() + 5000,
        row.idleExpiresAt.getTime(),
        row.absoluteExpiresAt.getTime(),
      ),
      user: {
        id: row.identityId,
        displayName: row.identity.displayName,
        emailVerified: row.identity.emailVerified,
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
      const keys = [
        this.key(`fence:session:${state.sessionId}`),
        this.key(`fence:identity:${state.identityId}`),
      ];
      if (state.workspace)
        keys.push(this.key(`fence:workspace:${state.workspace.id}`));
      const fences = await this.redis.mget(...keys);
      if (fences[0]) fail(401, "session_revoked");
      if (fences.some(Boolean) || state.leaseUntil <= Date.now())
        fail(503, "authorization_state_unavailable");
      // Preferences are mutable independently from the security lease. A durable
      // invalidation marker prevents an in-flight hydrate from restoring old data.
      if (checkPreferences) {
        const marker = await this.redis.get(
          this.key(
            `preferences:${state.identityId}:${state.workspace?.id ?? "none"}`,
          ),
        );
        if (marker && marker !== state.preferences?.revision)
          fail(503, "revision_not_available");
      }
    });
  }

  async lockCurrent(tx: Transaction, state: Authorization) {
    await tx.$queryRaw`SELECT "id" FROM "AppSession" WHERE "id" = ${state.sessionId} FOR SHARE`;
    if (state.workspace)
      await tx.$queryRaw`SELECT "id" FROM "AppWorkspace" WHERE "id" = ${state.workspace.id} FOR SHARE`;
    const session = await tx.appSession.findUnique({
      where: { id: state.sessionId },
    });
    if (!session || session.revokedAt) fail(401, "session_revoked");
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

  async invalidatePreferences(state: Authorization, revision: string) {
    await this.available(async () => {
      // Monotonic compare/set: delayed delivery cannot restore an older revision.
      await this.redis.eval(
        "local v=redis.call('GET',KEYS[1]); if not v or tonumber(v)<tonumber(ARGV[1]) then redis.call('SET',KEYS[1],ARGV[1]); end; return 1",
        1,
        this.key(`preferences:${state.identityId}:${state.workspace?.id}`),
        revision,
      );
      await this.redis.del(this.key(`binding:${state.bindingDigest}`));
    });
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
