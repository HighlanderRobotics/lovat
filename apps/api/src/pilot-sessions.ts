import type { PrismaClient } from "@lovat/db";
import { secret, hmac } from "./v2/platform/crypto.js";
import { mappedIdentity } from "./auth-pilot.js";

export function pilotSessions(db: PrismaClient, issuer: string, key: string) {
  const bindingKey = hmac(key, "lovat:pilot:bindings");
  async function issue(sessionId: string, platform: string) {
    const row = await db.authSession.findUnique({
      where: { id: sessionId },
      include: { user: true },
    });
    if (!row || !row.user.emailVerified || row.expiresAt <= new Date())
      return null;
    const identityId = await mappedIdentity(db, issuer, row.userId);
    if (!identityId) return null;
    const identity = await db.appIdentity.findUnique({
      where: { id: identityId },
      include: { memberships: { where: { state: "active" }, take: 2 } },
    });
    if (
      !identity?.legacyUserId ||
      identity.subject !== identity.legacyUserId ||
      identity.memberships.length > 1
    )
      return null;
    const user = await db.user.findUnique({
      where: { id: identity.legacyUserId },
    });
    if (
      !user?.emailVerified ||
      user.email.toLowerCase() !== row.user.email.toLowerCase() ||
      identity.email?.toLowerCase() !== row.user.email.toLowerCase()
    )
      return null;
    const material = secret();
    await db.appSession.create({
      data: {
        id: "pilot:" + row.id,
        identityId,
        clientId: "pilot:" + row.id,
        bindingDigest: hmac(bindingKey, material),
        digestKeyVersion: "pilot",
        installation: { id: secret(), platform, appVersion: "pilot" },
        activeWorkspaceId: identity.memberships[0]?.workspaceId,
        authenticatedAt: row.createdAt,
        idleExpiresAt: row.expiresAt,
        absoluteExpiresAt: row.expiresAt,
      },
    });
    return {
      accessToken: "pilot." + material,
      expiresAt: row.expiresAt.getTime(),
      profileId: user.id,
    };
  }
  async function resolve(token: string) {
    if (!/^pilot\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const session = await db.appSession.findUnique({
      where: { bindingDigest: hmac(bindingKey, token.slice(6)) },
      include: { identity: true },
    });
    if (
      !session ||
      session.revokedAt ||
      session.digestKeyVersion !== "pilot" ||
      session.clientId !== session.id ||
      !session.id.startsWith("pilot:") ||
      session.absoluteExpiresAt <= new Date() ||
      session.idleExpiresAt <= new Date()
    )
      return null;
    const identity = session.identity;
    if (
      !identity.authUserId ||
      identity.issuer !== issuer ||
      identity.authSwitchedAt ||
      identity.legacyUserId !== identity.subject
    )
      return null;
    const row = await db.authSession.findUnique({
      where: { id: session.id.slice(6) },
    });
    if (
      !row ||
      row.userId !== identity.authUserId ||
      row.expiresAt <= new Date()
    )
      return null;
    return {
      issuer,
      subject: identity.subject,
      clientId: session.clientId,
      token,
    };
  }
  async function revoke(token: string) {
    const proof = await resolve(token);
    if (proof)
      await db.$transaction([
        db.appSession.update({
          where: { id: proof.clientId },
          data: { revokedAt: new Date() },
        }),
        db.authSession.deleteMany({ where: { id: proof.clientId.slice(6) } }),
      ]);
  }
  return { bindingKey, issue, resolve, revoke };
}
export type PilotSessions = ReturnType<typeof pilotSessions>;
