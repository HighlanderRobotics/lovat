import type { Prisma } from "@lovat/db";
import type { Authorization } from "./authorization.js";
import { canonical, digest } from "./crypto.js";
import type { Transaction } from "./database.js";
import { resourceIds } from "./mapping.js";
import { fail } from "./problem.js";

/** Preferences can narrow these grants. They never grant access themselves. */
export function authorizedWorkspaceSources(
  viewerWorkspaceId: string,
): Prisma.AppWorkspaceWhereInput {
  return {
    OR: [
      { id: viewerWorkspaceId },
      { grantedTo: { some: { viewerWorkspaceId, revokedAt: null } } },
    ],
  };
}

export function allows<T>(
  rule: { mode: "INCLUDE" | "EXCLUDE"; items: T[] },
  value: T,
) {
  return rule.items.includes(value) === (rule.mode === "INCLUDE");
}

export type AnalysisSelection = {
  season?: string;
  eventIds?: string[];
  sourceWorkspaceIds?: string[];
};

export async function resolveAnalysisSources(
  tx: Transaction,
  state: Authorization,
  saved: NonNullable<Authorization["preferences"]>,
  input: AnalysisSelection,
) {
  const workspace = state.workspace;
  if (!workspace) fail(403, "membership_required");
  const requestedSeason = input.season;
  const season =
    requestedSeason === undefined ? saved.season : Number(requestedSeason);
  if (
    (requestedSeason !== undefined && !/^\d{4}$/.test(requestedSeason)) ||
    season < 1992 ||
    season > 2200
  )
    fail(400, "invalid_query");
  const explicitEvents = input.eventIds;
  const explicitSources = input.sourceWorkspaceIds;
  const mappings = explicitEvents
    ? await tx.appResourceMapping.findMany({
        where: { kind: "event", id: { in: explicitEvents } },
      })
    : [];
  if (explicitEvents && mappings.length !== explicitEvents.length)
    fail(404, "resource_not_found");

  const [rows, grants] = await Promise.all([
    tx.tournament.findMany({
      where: {
        seasonYear: season,
        ...(explicitEvents
          ? { key: { in: mappings.map((mapping) => mapping.legacyKey) } }
          : {
              key:
                saved.tournamentSourceRule.mode === "INCLUDE"
                  ? { in: saved.tournamentSourceRule.items }
                  : { notIn: saved.tournamentSourceRule.items },
            }),
      },
      orderBy: [{ startDate: "asc" }, { key: "asc" }],
      take: 2001,
      select: { key: true, name: true, startDate: true, eventType: true },
    }),
    tx.$queryRaw<{ id: string; team: number; name: string }[]>`
      SELECT w.id, w."legacyTeamNumber" AS team, w.name
      FROM "AppSourceGrant" g JOIN "AppWorkspace" w ON w.id = g."sourceWorkspaceId"
      WHERE g."viewerWorkspaceId" = ${workspace.id} AND g."revokedAt" IS NULL
      ORDER BY w.id LIMIT 1001 FOR SHARE OF g
    `,
  ]);
  if (explicitEvents && rows.length !== explicitEvents.length)
    fail(422, "incompatible_scope");
  if (rows.length > 2000 || grants.length > 1000)
    fail(503, "projection_too_large");
  const authorized = new Map(grants.map((source) => [source.id, source]));
  authorized.set(workspace.id, {
    id: workspace.id,
    team: workspace.teamNumber,
    name: workspace.name,
  });
  if (explicitSources?.some((id) => !authorized.has(id)))
    fail(403, "source_scope_denied");
  const sourceWorkspaceIds = (
    explicitSources ??
    [...authorized]
      .filter(([, source]) => allows(saved.teamSourceRule, source.team))
      .map(([id]) => id)
  )
    .slice()
    .sort();

  const eventIds = await resourceIds(
    tx,
    "event",
    rows.map((row) => row.key),
  );
  const events = rows.map((row) => ({ ...row, id: eventIds.get(row.key)! }));
  events.sort(
    (a, b) =>
      (a.startDate?.getTime() ?? Infinity) -
        (b.startDate?.getTime() ?? Infinity) || a.id.localeCompare(b.id),
  );

  return {
    season,
    events,
    sourceWorkspaceIds,
    sources: sourceWorkspaceIds.map((id) => authorized.get(id)!),
    visibilityRevision: digest(
      canonical([workspace.id, state.revision, sourceWorkspaceIds]),
    ),
  };
}
