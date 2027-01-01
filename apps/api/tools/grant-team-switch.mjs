// Explicit operator action only; no implicit grants and no default database.
import { createDb } from "@lovat/db";
const [id, role8033, role8433] = process.argv.slice(2);
const roles = new Map([
  [8033, role8033],
  [8433, role8433],
]);
if (
  process.env.LOVAT_TEAM_SWITCH_ADMIN !== "1" ||
  !process.env.DATABASE_URL ||
  !id ||
  [...roles.values()].some(
    (role) => !["ANALYST", "SCOUTING_LEAD"].includes(role),
  )
) {
  throw new Error(
    "Set LOVAT_TEAM_SWITCH_ADMIN=1 and the intended DATABASE_URL; pass the exact User.id, role for 8033, role for 8433.",
  );
}
const db = createDb(process.env.DATABASE_URL);
try {
  const result = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${id} FOR UPDATE`;
    const user = await tx.user.findUniqueOrThrow({
      where: { id },
      include: { teamSwitchGrants: true },
    });
    if (!roles.has(user.teamNumber) || roles.get(user.teamNumber) !== user.role)
      throw new Error("Existing team and role must match the grant.");
    if (user.teamSwitchGrants.length)
      throw new Error(
        "Grants already exist; reconcile existing grants separately.",
      );
    const verified = await tx.registeredTeam.count({
      where: {
        number: { in: [...roles.keys()] },
        emailVerified: true,
        teamApproved: true,
      },
    });
    if (verified !== 2)
      throw new Error(
        "Both teams must be registered, verified, and approved first.",
      );
    await tx.teamSwitchGrant.createMany({
      data: [...roles].map(([teamNumber, role]) => ({
        userId: id,
        teamNumber,
        role,
        teamSourceRule:
          teamNumber === user.teamNumber
            ? user.teamSourceRule
            : { mode: "INCLUDE", items: [teamNumber] },
        tournamentSourceRule:
          teamNumber === user.teamNumber
            ? user.tournamentSourceRule
            : { mode: "EXCLUDE", items: [] },
      })),
    });
    await tx.apiKey.updateMany({
      where: { userId: id, sourceTeamNumber: null },
      data: { sourceTeamNumber: user.teamNumber },
    });
    await tx.mutablePicklist.updateMany({
      where: { authorId: id, sourceTeamNumber: null },
      data: { sourceTeamNumber: user.teamNumber },
    });
    await tx.sharedPicklist.updateMany({
      where: { authorId: id, sourceTeamNumber: null },
      data: { sourceTeamNumber: user.teamNumber },
    });
    const identity = await tx.appIdentity.findUnique({
      where: { legacyUserId: id },
      include: { memberships: { include: { workspace: true } } },
    });
    if (identity) {
      const active = identity.memberships.filter(
        (row) => row.state === "active",
      );
      if (
        active.some(
          (row) =>
            row.workspace.legacyTeamNumber !== user.teamNumber ||
            row.role !== (user.role === "SCOUTING_LEAD" ? "admin" : "member"),
        )
      )
        throw new Error(
          "Resolve existing workspace membership and role conflicts before enrollment.",
        );
      await tx.appSession.updateMany({
        where: { identityId: identity.id, revokedAt: null },
        data: { revokedAt: new Date(), revision: { increment: 1 } },
      });
      await tx.appIdentity.update({
        where: { id: identity.id },
        data: { revision: { increment: 1 } },
      });
    }
    await tx.user.update({
      where: { id },
      data: { teamSwitchRevision: { increment: 1 } },
    });
    return { activeTeam: user.teamNumber, grantedTeams: [...roles.keys()] };
  });
  console.log(JSON.stringify(result));
} finally {
  await db.$disconnect();
}
