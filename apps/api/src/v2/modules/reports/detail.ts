import type { OperationOutput } from "@lovat/contracts";
import { games, GameError } from "@lovat/analysis";
import { legacyAnalysisInput } from "@lovat/analysis/2026";
import type { Transaction } from "../../platform/database.js";
import { canonical, digest } from "../../platform/crypto.js";
import { fail } from "../../platform/problem.js";
import { resourceIds } from "../../platform/mapping.js";
import { reportCaptureRevision, type visibleReport } from "./source.js";

type Detail = OperationOutput<"reports.detail">;
type EventSchedule = OperationOutput<"events.matches">;
type Source = Awaited<ReturnType<typeof visibleReport>>;

export const reliability: Record<string, Detail["reliability"]> = {
  UNVERIFIED: "unverified",
  VERIFIED: "verified",
  FLAGGED: "flagged",
  FLAGGED_SYSTEM: "flagged",
  FLAGGED_USER: "flagged",
  BAD_REPORT: "bad_report",
};
const label = (value: string) =>
  value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (char) => char.toUpperCase());

export async function projectReport(
  tx: Transaction,
  source: Source,
  reportId: string,
  readMatch: (eventId: string, key: string) => Promise<EventSchedule>,
  metricId?: string,
) {
  const selection = {
    reliability: true,
    scouter: { select: { name: true, sourceTeamNumber: true } },
    teamMatchData: {
      select: {
        key: true,
        teamNumber: true,
        matchType: true,
        matchNumber: true,
        tournamentKey: true,
        matchKey: true,
        station: true,
        alliance: true,
        disqualified: true,
        surrogate: true,
        robotBuild: { select: { id: true, displayName: true } },
        team: { select: { name: true } },
        tournament: {
          select: {
            name: true,
            seasonYear: true,
            timezone: true,
            date: true,
            startDate: true,
            endDate: true,
          },
        },
      },
    },
  } as const;
  const row =
    source.kind === "legacy"
      ? await tx.scoutReport.findUnique({
          where: { uuid: source.uuid },
          select: { ...selection, robotRoles: true },
        })
      : await tx.gameReport.findUnique({
          where: { uuid: source.uuid },
          select: {
            ...selection,
            gameId: true,
            gameVersion: true,
            reportVersion: true,
            data: true,
          },
        });
  if (!row) fail(404, "resource_not_found");
  const target = row.teamMatchData;
  const tournament = target.tournament;
  const level =
    target.matchType === "QUALIFICATION"
      ? "qualification"
      : target.matchType === "PRACTICE"
        ? "practice"
        : "playoff";
  const prefix =
    level === "qualification" ? "Q" : level === "practice" ? "P" : "E";
  const matchKey =
    target.matchKey ??
    target.tournamentKey +
      "_" +
      prefix.toLowerCase() +
      "m" +
      target.matchNumber;
  const teamKey = String(target.teamNumber);
  const participantKey = JSON.stringify([target.tournamentKey, teamKey]);
  const [eventIds, matchIds, teamIds, participants, owner] = await Promise.all([
    resourceIds(tx, "event", [target.tournamentKey]),
    resourceIds(tx, "match", [matchKey]),
    resourceIds(tx, "team", [teamKey]),
    resourceIds(tx, "participant", [participantKey]),
    tx.appWorkspace.findUnique({
      where: { legacyTeamNumber: row.scouter.sourceTeamNumber },
      select: { id: true, name: true },
    }),
  ]);
  if (
    !owner ||
    !tournament.seasonYear ||
    !tournament.timezone ||
    !tournament.startDate ||
    !tournament.endDate
  )
    fail(503, "report_projection_unavailable");
  const eventId = eventIds.get(target.tournamentKey)!;
  const matchId = matchIds.get(matchKey)!;
  const event = {
    eventId,
    name: tournament.name,
    season: tournament.seasonYear,
    timeZone: tournament.timezone,
    startsOn: tournament.startDate.toISOString().slice(0, 10),
    endsOn: tournament.endDate.toISOString().slice(0, 10),
  };
  const participant: Detail["participant"] = {
    participantId: participants.get(participantKey)!,
    team: {
      teamId: teamIds.get(teamKey)!,
      name: target.robotBuild?.displayName ?? target.team.name,
      teamNumber: target.teamNumber,
      mediaId: null,
    },
    robotBuildId: target.robotBuild?.id ?? null,
    surrogate: target.surrogate === true,
    disqualified: target.disqualified === true,
  };
  let match: Detail["match"] | undefined;
  if (target.matchKey) {
    const schedule = await readMatch(eventId, matchKey);
    const item = schedule.items.find(
      (entry) => entry.kind === "match" && entry.match.matchId === matchId,
    );
    if (item?.kind === "match") match = item.match;
  }
  if (!match) {
    const alliance = (color: "RED" | "BLUE") => ({
      stations: [1, 2, 3].map((station) => ({
        station,
        participant:
          target.alliance === color && target.station === station
            ? participant
            : null,
        coverage: {
          ownReportCount: 0,
          sharedReportCount: 0,
          displayReport: null,
        },
      })),
      result: { score: null, rankingPoints: null },
    });
    const bare: Omit<Detail["match"], "revision"> = {
      matchId,
      eventId,
      label: prefix + target.matchNumber,
      level,
      displayOrder: target.matchNumber,
      matchNumber: target.matchNumber,
      setNumber: null,
      status: "awaiting_result",
      scheduledAt: null,
      predictedStartAt: null,
      actualStartAt: null,
      alliances: { red: alliance("RED"), blue: alliance("BLUE") },
      resultStatus: "unpublished",
      winningAlliance: null,
      prediction: null,
      coverage: {
        ownReportCount: 0,
        sharedReportCount: 0,
        coveredParticipantCount: 0,
        expectedParticipantCount: target.station && target.alliance ? 1 : 0,
        state: "none",
      },
    };
    match = { ...bare, revision: digest(canonical(bare)) };
  }

  let groups: Detail["groups"] = [];
  let roles =
    "robotRoles" in row
      ? row.robotRoles.map((role) => ({
          optionId: role.toLowerCase(),
          label: label(role),
        }))
      : [];

  let metricsStatus: Detail["metricsStatus"] = "unsupported";
  const version = "gameVersion" in row ? row.gameVersion : 1;
  const recordedGame = "gameId" in row ? row.gameId : "frc-2026";
  let game;
  try {
    game = games.get(source.season ?? event.season, version);
  } catch (error) {
    if (!(error instanceof GameError)) throw error;
  }
  const reportVersion = Number(source.captureVersion);
  const captureRevision = reportCaptureRevision(source);
  if (
    game?.descriptor.id === recordedGame &&
    game.descriptor.reportSchemas[String(reportVersion)]
  ) {
    const identity = {
      uuid: source.uuid,
      teamNumber: target.teamNumber,
      matchKey: target.key,
      tournamentKey: target.tournamentKey,
      tournamentDate: tournament.date ?? event.startsOn,
    };
    const metrics = game.metrics
      .metadata()
      .filter(
        (metric) =>
          metric.kind === "number" && (!metricId || metric.id === metricId),
      );
    try {
      if (!metricId && "data" in row && recordedGame === "frc-2026") {
        const data = game.validate(row.data, reportVersion);
        if (Array.isArray(data.robotRoles)) {
          roles = data.robotRoles
            .filter((role): role is string => typeof role === "string")
            .map((role) => ({
              optionId: role.toLowerCase(),
              label: label(role),
            }));
        }
      }
      const captured =
        "data" in row
          ? {
              ...identity,
              data: row.data,
              gameId: row.gameId,
              gameVersion: version,
              reportVersion,
            }
          : await (async () => {
              const raw = await tx.scoutReport.findUniqueOrThrow({
                where: { uuid: source.uuid },
                include: {
                  events: {
                    orderBy: [{ time: "asc" }, { eventUuid: "asc" }],
                    take: 10001,
                  },
                },
              });
              if (raw.events.length > 10000) fail(503, "projection_too_large");
              return legacyAnalysisInput({ ...raw, ...identity });
            })();
      const result = game.analyze([captured], {
        teams: [identity.teamNumber],
        metrics: metrics.map(({ id }) => id),
        season: game.descriptor.season,
        timeline: false,
      }).teams[String(identity.teamNumber)].metrics;
      const items: Detail["groups"][number]["items"] = metrics.map((metric) => {
        const projected = result[metric.id]?.value;
        const value =
          typeof projected === "number" && Number.isFinite(projected)
            ? projected
            : null;
        const definitionVersion = String(metric.version);
        return {
          descriptor: {
            metricId: metric.id,
            label: metric.label,
            shortLabel: metric.label,
            unit: metric.unit,
            definitionVersion,
            categoryId: "match",
            direction:
              metric.rankingDirection === "ascending"
                ? "lower"
                : metric.rankingDirection === "descending"
                  ? "higher"
                  : "neutral",
            precision: Math.min(metric.precision, 6),
            renderer: "numeric",
            relatedMetricIds: metric.dependencies,
            definitionText: metric.label,
          },
          result: {
            value,
            availability: value === null ? "missing" : "available",
            reasonCode: value === null ? "missing_observation" : null,
            samples: {
              reportCount: 1,
              matchCount: value === null ? 0 : 1,
              missingMatchCount: value === null ? 1 : 0,
              excludedReportCount: 0,
            },
            rank: null,
            provenance: {
              origin: "lovat",
              definitionVersion,
              inputRevision: captureRevision,
              updatedAt: source.submittedAt.toISOString(),
            },
          },
        };
      });
      groups = items.length ? [{ id: "match", label: "Match", items }] : [];
      metricsStatus =
        items.length &&
        items.every((item) => item.result.availability === "available")
          ? "available"
          : "partial";
    } catch (error) {
      if (error instanceof GameError)
        fail(503, "report_projection_unavailable");
      throw error;
    }
  }
  return {
    reportId,
    captureRevision,
    reportSchemaVersion: source.captureVersion,
    event,
    match,
    participant,
    attribution: {
      sourceWorkspace: {
        workspaceId: owner.id,
        displayName: owner.name,
        teamNumber: row.scouter.sourceTeamNumber,
      },
      scouter:
        source.own && row.scouter.name
          ? { displayName: row.scouter.name, attributionKind: "named" as const }
          : { displayName: "Scouter", attributionKind: "unknown" as const },
      observedAt: source.startTime.toISOString(),
      submittedAt: source.submittedAt.toISOString(),
    },
    metricsStatus,
    groups,
    roles,
    reliability: reliability[row.reliability] ?? "unknown",
  } satisfies Omit<Detail, "flag" | "notes" | "capabilities">;
}
