import { games, GameError } from "@lovat/games";
import type { OperationOutput } from "@lovat/contracts";
import type { Transaction } from "../../platform/database.js";
import { canonical, digest } from "../../platform/crypto.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteContext } from "../../platform/routes.js";
import { allows } from "../../platform/sources.js";
import type { PreferencesService } from "../preferences/service.js";

type Scope = OperationOutput<"team.matches">["scope"];

export const scopeQueries = ["season", "robotBuildId"] as const;
export const scopeArrays = { eventIds: 20, sourceWorkspaceIds: 50 } as const;

export async function teamScope(
  tx: Transaction,
  context: RouteContext,
  preferences: PreferencesService,
) {
  const state = session(context);
  const saved = preferences.get(state);
  const workspace = state.workspace!;
  const requestedSeason = context.query.season;
  const season =
    requestedSeason === undefined ? saved.season : Number(requestedSeason);
  if (
    (requestedSeason !== undefined && !/^\d{4}$/.test(requestedSeason)) ||
    season < 1992 ||
    season > 2200
  )
    fail(400, "invalid_query");

  const teamMapping = await tx.appResourceMapping.findUnique({
    where: { id: context.params.teamId },
  });
  if (teamMapping?.kind !== "team") fail(404, "resource_not_found");
  const number = Number(teamMapping.legacyKey);
  const record = await tx.team.findUnique({
    where: { number },
    select: {
      name: true,
      seasons: { where: { seasonYear: season }, select: { name: true } },
    },
  });
  if (!record) fail(404, "resource_not_found");
  // The current schema has no durable team-to-build association.
  if (context.query.robotBuildId !== undefined) fail(422, "incompatible_scope");

  const explicitEvents = context.repeatedQuery?.eventIds;
  const explicitSources = context.repeatedQuery?.sourceWorkspaceIds;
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
      select: { key: true, name: true, startDate: true },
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
  let definitionRevision = `unsupported:${season}`;
  try {
    const game = games.get(season);
    definitionRevision = `${game.descriptor.id}:${game.descriptor.version}`;
  } catch (error) {
    if (!(error instanceof GameError)) throw error;
  }
  const scope: Scope = {
    season,
    eventIds: events.map((event) => event.id),
    sourceWorkspaceIds,
    robotBuildId: null,
    visibilityRevision: digest(
      canonical([workspace.id, state.revision, sourceWorkspaceIds]),
    ),
    aggregationPolicyId: "robot-match:v1",
    definitionRevision,
  };
  return {
    team: {
      teamId: teamMapping.id,
      teamNumber: number,
      name: record.seasons[0]?.name ?? record.name,
      mediaId: null,
    },
    scope,
    events,
    sources: sourceWorkspaceIds.map((id) => authorized.get(id)!),
  };
}
