import type { Authorizer } from "../../platform/authorization.js";
import { transaction, type Database } from "../../platform/database.js";
import { resourceIds } from "../../platform/mapping.js";
import { capabilities, requireAdmin } from "../../platform/policy.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";
import type { PreferencesService } from "../preferences/service.js";

export function workspaceSummary(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
): RouteBinding {
  return {
    operationId: "workspace.get",
    authentication: "session",
    queries: ["season"],
    async handle(context) {
      const state = session(context);
      requireAdmin(state.role);
      const prefs = preferences.get(state);
      const workspace = state.workspace!;
      const requested = context.query.season;
      const season = requested === undefined ? prefs.season : Number(requested);
      if (
        requested !== undefined &&
        (!/^[1-2]\d{3}$/.test(requested) || season < 1992 || season > 2200)
      ) {
        fail(400, "invalid_query");
      }
      return transaction(db, async (tx) => {
        await authorizer.lockCurrent(tx, state);
        const identity = await tx.appIdentity.findUniqueOrThrow({
          where: { id: state.identityId },
          select: { legacyUserId: true },
        });
        if (identity.legacyUserId) {
          const legacy = await tx.user.findUnique({
            where: { id: identity.legacyUserId },
            select: { role: true, teamNumber: true },
          });
          if (
            legacy?.role !== "SCOUTING_LEAD" ||
            legacy.teamNumber !== workspace.teamNumber
          )
            fail(403, "permission_denied");
        }
        const registration = await tx.registeredTeam.findUnique({
          where: { number: workspace.teamNumber },
          select: { email: true, emailVerified: true, teamApproved: true },
        });
        if (!registration?.teamApproved || !registration.emailVerified)
          fail(403, "verification_required");
        const teamId = (
          await resourceIds(tx, "team", [String(workspace.teamNumber)])
        ).get(String(workspace.teamNumber));
        const memberCount = await tx.appMembership.count({
          where: { workspaceId: workspace.id, state: "active" },
        });
        const [stats] = await tx.$queryRaw<
          {
            reportsSubmitted: number;
            matchesScouted: number;
            eventsScouted: number;
          }[]
        >`
          SELECT count(*)::int AS "reportsSubmitted",
            count(DISTINCT m."matchKey")::int AS "matchesScouted",
            count(DISTINCT t."key")::int AS "eventsScouted"
          FROM (
            SELECT r."teamMatchKey", r."scouterUuid" FROM "ScoutReport" AS r
            WHERE NOT r."training"
            UNION ALL
            SELECT r."teamMatchKey", r."scouterUuid" FROM "GameReport" AS r
            WHERE NOT r."training" AND r."seasonYear" = ${season}
          ) AS reports
          JOIN "Scouter" AS s ON s."uuid" = reports."scouterUuid"
          JOIN "TeamMatchData" AS m ON m."key" = reports."teamMatchKey"
          JOIN "Tournament" AS t ON t."key" = m."tournamentKey"
          WHERE s."sourceTeamNumber" = ${workspace.teamNumber}
            AND t."seasonYear" = ${season} AND m."matchType" <> 'PRACTICE'
        `;
        const asOf = new Date().toISOString();
        const current = await tx.appWorkspace.findUniqueOrThrow({
          where: { id: workspace.id },
          select: { authorizationRevision: true },
        });
        return {
          generatedAt: asOf,
          data: {
            workspaceId: workspace.id,
            teamId,
            teamNumber: workspace.teamNumber,
            verifiedContactEmail: registration.email,
            season,
            stats: { ...stats, asOf },
            memberCount,
            capabilities: capabilities(state.role),
            revision: String(current.authorizationRevision),
          },
        };
      });
    },
  };
}
