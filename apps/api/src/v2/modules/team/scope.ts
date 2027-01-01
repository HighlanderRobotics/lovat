import { isOffseasonEvent } from "@lovat/db";
import { games, GameError } from "@lovat/analysis";
import type { OperationOutput } from "@lovat/contracts";
import type { Transaction } from "../../platform/database.js";
import { fail } from "../../platform/problem.js";
import type { Authorization } from "../../platform/authorization.js";
import {
  resolveAnalysisSources,
  type AnalysisSelection,
} from "../../platform/sources.js";
import type { PreferencesService } from "../preferences/service.js";

type Scope = OperationOutput<"team.matches">["scope"];

export type TeamSelection = AnalysisSelection & {
  teamId: string;
  robotBuildId?: string;
};

export type PageQuery = { limit?: string; cursor?: string };

export async function teamScope(
  tx: Transaction,
  state: Authorization,
  selection: TeamSelection,
  preferences: PreferencesService,
) {
  const saved = preferences.get(state);
  const resolved = await resolveAnalysisSources(tx, state, saved, selection);
  const {
    season,
    events: allowedEvents,
    sources,
    sourceWorkspaceIds,
    visibilityRevision,
  } = resolved;
  const teamMapping = await tx.appResourceMapping.findUnique({
    where: { id: selection.teamId },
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
  const builds = await tx.eventRobotBuild.findMany({
    where: {
      teamNumber: number,
      tournamentKey: { in: allowedEvents.map((event) => event.key) },
    },
  });
  const selectedBuild = selection.robotBuildId
    ? builds.find((build) => build.id === selection.robotBuildId)
    : allowedEvents.length === 1
      ? builds.find((build) => build.tournamentKey === allowedEvents[0]?.key)
      : undefined;
  if (selection.robotBuildId !== undefined && !selectedBuild)
    fail(422, "incompatible_scope");
  // Numeric aliases are valid only in a selected event/build. The same numeric
  // slot in other events can mean a different robot or a regular FRC team.
  const remappedEvents = new Set(builds.map((build) => build.tournamentKey));
  const events = selectedBuild
    ? allowedEvents.filter((event) => event.key === selectedBuild.tournamentKey)
    : allowedEvents.filter(
        (event) =>
          !remappedEvents.has(event.key) &&
          (allowedEvents.length === 1 || !isOffseasonEvent(event.eventType)),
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
    robotBuildId: selectedBuild?.id ?? null,
    visibilityRevision,
    aggregationPolicyId: "robot-match:v1",
    definitionRevision,
  };
  return {
    team: {
      teamId: teamMapping.id,
      teamNumber: number,
      name:
        selectedBuild?.displayName ?? record.seasons[0]?.name ?? record.name,
      mediaId: null,
    },
    scope,
    events,
    sources,
  };
}
