import type { PrismaClient, Prisma } from "@lovat/db";
import { HttpError } from "../errors.js";
import type { StoredIdentity } from "../auth.js";
import type { Session } from "../http/router.js";

export const pilotTeams = [8033, 8433] as const;
export type PilotGrant = {
  teamNumber: number;
  role: "ANALYST" | "SCOUTING_LEAD";
  teamSourceRule: unknown;
  tournamentSourceRule: unknown;
  team: {
    emailVerified: boolean;
    teamApproved: boolean;
    team: { name: string };
  };
};

export function pilotGrant(
  grants: readonly PilotGrant[],
  number: number | null,
) {
  return grants.find(
    (grant) =>
      grant.teamNumber === number &&
      pilotTeams.some((team) => team === number) &&
      grant.team.emailVerified &&
      grant.team.teamApproved,
  );
}

export function canSwitch(
  user: Pick<StoredIdentity, "teamNumber" | "teamSwitchGrants">,
) {
  const grants = user.teamSwitchGrants ?? [];
  return (
    pilotTeams.every((number) => pilotGrant(grants, number)) &&
    pilotTeams.some((number) => number === user.teamNumber)
  );
}

/** A revision, not just a team number, rejects requests after A → B → A. */
export function teamContext(
  user: Pick<
    StoredIdentity,
    "teamNumber" | "teamSwitchRevision" | "teamSwitchGrants"
  >,
): string | undefined {
  if (!user.teamSwitchRevision && !user.teamSwitchGrants?.length)
    return undefined;
  return `${user.teamNumber ?? 0}:${user.teamSwitchRevision ?? 0}`;
}

export function assertTeamContext(session: Session, supplied: unknown) {
  if (session.tokenType === "apiKey") return;
  const expected = teamContext(session.user);
  if (expected !== undefined && supplied !== expected)
    throw new HttpError(
      409,
      "TEAM_CONTEXT_CHANGED",
      "Your active team changed. Reload your Dashboard.",
    );
}

export function scopedUserWhere(actor: StoredIdentity) {
  return {
    id: actor.id,
    ...(teamContext(actor) !== undefined
      ? {
          teamNumber: actor.teamNumber,
          teamSwitchRevision: actor.teamSwitchRevision ?? 0,
        }
      : {}),
  };
}

export function protectPilotAccount(actor: {
  teamSwitchGrants?: unknown[];
  teamSwitchRevision?: number;
}) {
  if (actor.teamSwitchGrants?.length)
    throw new HttpError(
      409,
      "PILOT_MANAGED_ACCOUNT",
      "A Lovat operator manages this account's team membership.",
    );
}

/** Pin API keys and previously author-scoped picklists before moving an account. */
export async function changeActiveTeam(
  db: PrismaClient,
  session: Session,
  destination: number,
  supplied: unknown,
) {
  if (session.tokenType !== "jwt")
    throw new HttpError(403, "JWT_REQUIRED", "A Dashboard session is required");
  if (!pilotTeams.some((number) => number === destination))
    throw new HttpError(
      403,
      "TEAM_SWITCH_FORBIDDEN",
      "This team is not available.",
    );
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${session.user.id} FOR UPDATE`;
    const actor = await tx.user.findUnique({
      where: { id: session.user.id },
      include: {
        team: { select: { emailVerified: true } },
        teamSwitchGrants: {
          include: {
            team: {
              select: {
                emailVerified: true,
                teamApproved: true,
                team: { select: { name: true } },
              },
            },
          },
        },
      },
    });
    if (!actor || !canSwitch(actor))
      throw new HttpError(
        403,
        "TEAM_SWITCH_FORBIDDEN",
        "Team switching is not enabled for your account.",
      );
    assertTeamContext({ tokenType: "jwt", user: actor }, supplied);
    const source = actor.teamNumber!;
    const sourceGrant = pilotGrant(actor.teamSwitchGrants, source)!;
    const targetGrant = pilotGrant(actor.teamSwitchGrants, destination)!;
    if (actor.role !== sourceGrant.role)
      throw new HttpError(
        409,
        "PILOT_ROLE_CHANGED",
        "Contact a Lovat operator to reconcile your team role.",
      );
    if (source === destination)
      return { teamNumber: source, revision: actor.teamSwitchRevision };
    // Independent team ownership survives future changes to the author's active membership.
    await tx.apiKey.updateMany({
      where: { userId: actor.id, sourceTeamNumber: null },
      data: { sourceTeamNumber: source },
    });
    await tx.mutablePicklist.updateMany({
      where: { authorId: actor.id, sourceTeamNumber: null },
      data: { sourceTeamNumber: source },
    });
    await tx.sharedPicklist.updateMany({
      where: { authorId: actor.id, sourceTeamNumber: null },
      data: { sourceTeamNumber: source },
    });
    await tx.teamSwitchGrant.update({
      where: { userId_teamNumber: { userId: actor.id, teamNumber: source } },
      data: {
        teamSourceRule: actor.teamSourceRule as Prisma.InputJsonValue,
        tournamentSourceRule:
          actor.tournamentSourceRule as Prisma.InputJsonValue,
      },
    });
    // Existing verified v2 sessions must not continue in the old workspace.
    // Mirror only the two pilot teams; unrelated memberships cause a safe refusal.
    const identity = await tx.appIdentity.findUnique({
      where: { legacyUserId: actor.id },
      include: { memberships: { include: { workspace: true } } },
    });
    if (identity) {
      if (
        identity.memberships.some(
          (membership) =>
            membership.state === "active" &&
            !pilotTeams.some(
              (team) => team === membership.workspace.legacyTeamNumber,
            ),
        )
      )
        throw new HttpError(
          409,
          "TEAM_SWITCH_FORBIDDEN",
          "An unrelated workspace membership must be resolved first.",
        );
      const workspace = await tx.appWorkspace.upsert({
        where: { legacyTeamNumber: destination },
        create: {
          legacyTeamNumber: destination,
          name: targetGrant.team.team.name,
        },
        update: {},
      });
      await tx.appMembership.updateMany({
        where: {
          identityId: identity.id,
          state: "active",
          workspaceId: { not: workspace.id },
        },
        data: { state: "removed", revision: { increment: 1 } },
      });
      const role = targetGrant.role === "SCOUTING_LEAD" ? "admin" : "member";
      await tx.appMembership.upsert({
        where: {
          identityId_workspaceId: {
            identityId: identity.id,
            workspaceId: workspace.id,
          },
        },
        create: {
          identityId: identity.id,
          workspaceId: workspace.id,
          role,
          sourceIntroCompleted: true,
        },
        update: { role, state: "active", revision: { increment: 1 } },
      });
      await tx.appPreferences.upsert({
        where: {
          identityId_workspaceId: {
            identityId: identity.id,
            workspaceId: workspace.id,
          },
        },
        create: {
          identityId: identity.id,
          workspaceId: workspace.id,
          season: new Date().getFullYear(),
          teamSourceRule: targetGrant.teamSourceRule as Prisma.InputJsonValue,
          tournamentSourceRule:
            targetGrant.tournamentSourceRule as Prisma.InputJsonValue,
        },
        update: {},
      });
      await tx.appIdentity.update({
        where: { id: identity.id },
        data: { revision: { increment: 1 }, teamChoice: "joined" },
      });
      await tx.appSession.updateMany({
        where: { identityId: identity.id, revokedAt: null },
        data: { revokedAt: new Date(), revision: { increment: 1 } },
      });
    }
    const updated = await tx.user.update({
      where: { id: actor.id, teamSwitchRevision: actor.teamSwitchRevision },
      data: {
        teamNumber: destination,
        role: targetGrant.role,
        teamSourceRule: targetGrant.teamSourceRule as Prisma.InputJsonValue,
        tournamentSourceRule:
          targetGrant.tournamentSourceRule as Prisma.InputJsonValue,
        teamSwitchRevision: { increment: 1 },
      },
      select: { teamSwitchRevision: true },
    });
    return { teamNumber: destination, revision: updated.teamSwitchRevision };
  });
}

/** API key authority follows its original team, never the account's new active team. */
export function keyIdentity(
  user: StoredIdentity,
  boundTeam: number | null,
): StoredIdentity {
  if (boundTeam === null || boundTeam === user.teamNumber) return user;
  const grant = pilotGrant(user.teamSwitchGrants ?? [], boundTeam);
  if (!grant)
    throw new HttpError(
      401,
      "INVALID_API_KEY",
      "The API key's original team is no longer available.",
    );
  return {
    ...user,
    teamNumber: boundTeam,
    role: grant.role,
    teamSourceRule: grant.teamSourceRule,
    tournamentSourceRule: grant.tournamentSourceRule,
    team: { emailVerified: grant.team.emailVerified },
  };
}
