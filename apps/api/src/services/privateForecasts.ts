import { randomUUID } from "node:crypto";
import type { Prisma } from "@lovat/db";
import {
  privateForecastRequestSchema,
  privateForecastHistorySchema,
  privateForecastSnapshotSchema,
  type PrivateForecastSnapshot,
} from "@lovat/api";
import { accessScope, type AccessScope } from "../auth.js";
import { selectAnalysisSources } from "./analysis/scope.js";
import { type Analyze } from "./analysis.js";
import { HttpError } from "../errors.js";
import {
  ServiceRouter,
  Reply,
  identifier,
  input,
  user,
  writable,
  type Context,
} from "../http/router.js";

type DB = Prisma.TransactionClient | Context["db"];
const path = "/v1/manager/forecast-history/:event";
// Dedicated immutable resource; generic workspace endpoints do not accept this kind.
const kind = "private-forecast-v1";
const select = {
  key: true,
  tournamentKey: true,
  matchNumber: true,
  status: true,
  scheduledTime: true,
  predictedTime: true,
  actualTime: true,
  postResultTime: true,
  alliances: { select: { color: true, score: true } },
  teamSlots: {
    select: {
      teamNumber: true,
      robotBuildId: true,
      alliance: true,
      station: true,
    },
  },
} satisfies Prisma.MatchSelect;
type OfficialMatch = Prisma.MatchGetPayload<{ select: typeof select }>;
function lineup(row: OfficialMatch) {
  const sorted = [...row.teamSlots].sort(
    (a, b) =>
      (a.alliance === "RED" ? 0 : 3) +
      (a.station ?? 0) -
      ((b.alliance === "RED" ? 0 : 3) + (b.station ?? 0)),
  );
  if (
    sorted.length !== 6 ||
    sorted.some(
      (s, i) =>
        s.alliance !== (i < 3 ? "RED" : "BLUE") || s.station !== (i % 3) + 1,
    ) ||
    new Set(sorted.map((s) => s.teamNumber)).size !== 6
  )
    return null;
  return sorted.map(({ teamNumber, robotBuildId }) => ({
    teamNumber,
    robotBuildId,
  }));
}
function sameLineup(
  a: readonly { teamNumber: number; robotBuildId: string | null }[],
  b: readonly { teamNumber: number; robotBuildId: string | null }[],
) {
  return (
    a.length === b.length &&
    a.every(
      (s, i) =>
        s.teamNumber === b[i].teamNumber &&
        s.robotBuildId === b[i].robotBuildId,
    )
  );
}
function canCapture(row: OfficialMatch, now: Date) {
  return (
    row.status === "SCHEDULED" &&
    row.scheduledTime !== null &&
    row.scheduledTime > now &&
    (!row.predictedTime || row.predictedTime > now) &&
    row.actualTime === null &&
    row.postResultTime === null &&
    row.alliances.every((a) => a.score === null) &&
    lineup(row) !== null
  );
}
function evaluation(snapshot: PrivateForecastSnapshot, row?: OfficialMatch) {
  const missing = { actualRed: null, actualBlue: null };
  if (!row || row.status === "CANCELED")
    return { status: "not_available" as const, ...missing };
  if (!sameLineup(snapshot.lineup, lineup(row) ?? []))
    return { status: "lineup_changed" as const, ...missing };
  if (
    row.actualTime &&
    row.actualTime.getTime() <= Date.parse(snapshot.capturedAt)
  )
    return { status: "capture_not_before_start" as const, ...missing };
  if (row.status !== "COMPLETED")
    return { status: "pending" as const, ...missing };
  if (
    !row.actualTime ||
    !row.postResultTime ||
    row.postResultTime < row.actualTime ||
    row.postResultTime > new Date()
  )
    return { status: "official_timing_missing" as const, ...missing };
  const actualRed = row.alliances.find((a) => a.color === "RED")?.score,
    actualBlue = row.alliances.find((a) => a.color === "BLUE")?.score;
  if (
    actualRed == null ||
    actualBlue == null ||
    actualRed < 0 ||
    actualBlue < 0
  )
    return { status: "not_available" as const, ...missing };
  return { status: "scored" as const, actualRed, actualBlue };
}
function scoped(scope: AccessScope, event: string) {
  const selected = selectAnalysisSources(scope, {
    teamNumbers: [scope.teamNumber],
    tournamentKeys: [event],
  });
  if (
    !selected.sources.teams.items.length ||
    !selected.sources.tournaments.items.length
  )
    throw new HttpError(
      403,
      "FORECAST_SOURCE_DENIED",
      "Your current data source settings exclude your team or event",
    );
  return selected;
}
async function freshScope(db: DB, ctx: Context, event: string, lead = false) {
  const identity = user(ctx);
  const current = await db.user.findUnique({
    where: { id: identity.id },
    select: {
      id: true,
      teamNumber: true,
      role: true,
      teamSwitchRevision: true,
      teamSourceRule: true,
      tournamentSourceRule: true,
      team: { select: { emailVerified: true } },
    },
  });
  if (
    !current ||
    current.teamNumber !== identity.teamNumber ||
    current.teamSwitchRevision !== (identity.teamSwitchRevision ?? 0)
  )
    throw new HttpError(
      409,
      "TEAM_CONTEXT_CHANGED",
      "Your active team changed. Refresh first.",
    );
  if (lead && current.role !== "SCOUTING_LEAD")
    throw new HttpError(
      403,
      "SCOUTING_LEAD_REQUIRED",
      "Only scouting leads can capture forecasts",
    );
  return scoped(accessScope(current), event);
}
async function listMatches(db: DB, event: string) {
  const tournament = await db.tournament.findUnique({
    where: { key: event },
    select: { seasonYear: true, officialDataUpdatedAt: true },
  });
  if (!tournament?.seasonYear)
    throw new HttpError(404, "NOT_FOUND", "Event not found");
  const matches = await db.match.findMany({
    where: { tournamentKey: event, competitionLevel: "QUALIFICATION" },
    select,
    orderBy: { matchNumber: "asc" },
    take: 1001,
  });
  if (matches.length > 1000)
    throw new HttpError(
      413,
      "TOO_MANY_MATCHES",
      "The event schedule exceeds the forecast history limit",
    );
  return { tournament, matches };
}
function stored(row: { payload: unknown }, event: string) {
  const decoded = privateForecastSnapshotSchema.safeParse(row.payload);
  if (!decoded.success || decoded.data.event !== event)
    throw new HttpError(
      503,
      "FORECAST_UNAVAILABLE",
      "Saved forecast data is unavailable",
    );
  return decoded.data;
}
async function existing(
  db: DB,
  teamNumber: number,
  key: string,
  event: string,
) {
  const row = await db.dashboardResource.findUnique({
    where: { teamNumber_kind_id: { teamNumber, kind, id: key } },
  });
  return row && !row.deleted ? stored(row, event) : null;
}
export function registerPrivateForecasts(
  router: ServiceRouter,
  analyze: Analyze,
) {
  router.add("GET", path, "verified", async (ctx) => {
    writable(ctx);
    const event = input(identifier, ctx.params.event);
    const scope = await freshScope(ctx.db, ctx, event);
    const { tournament, matches } = await listMatches(ctx.db, event);
    const storedRows = await ctx.db.dashboardResource.findMany({
      where: {
        teamNumber: scope.teamNumber,
        kind,
        deleted: false,
        payload: { path: ["event"], equals: event },
      },
      select: { payload: true },
      take: 1001,
      orderBy: { id: "asc" },
    });
    if (storedRows.length > 1000)
      throw new HttpError(
        413,
        "TOO_MANY_FORECASTS",
        "The event forecast history exceeds its limit",
      );
    const snapshots = storedRows.map((row) => stored(row, event));
    const now = new Date();
    const candidates =
      tournament.seasonYear === 2026 &&
      tournament.officialDataUpdatedAt &&
      tournament.officialDataUpdatedAt <= now
        ? matches
            .filter(
              (m) =>
                canCapture(m, now) &&
                !snapshots.some((s) => s.matchKey === m.key),
            )
            .map((m) => ({
              matchKey: m.key,
              label: "Q" + m.matchNumber,
              scheduledAt: m.scheduledTime!.toISOString(),
            }))
        : [];
    await freshScope(ctx.db, ctx, event);
    return privateForecastHistorySchema.parse({
      event,
      teamNumber: scope.teamNumber,
      season: tournament.seasonYear,
      candidates,
      rows: snapshots.map((snapshot) => ({
        snapshot,
        ...evaluation(
          snapshot,
          matches.find((m) => m.key === snapshot.matchKey),
        ),
      })),
    });
  });
  router.add("POST", path, "lead", async (ctx) => {
    const event = input(identifier, ctx.params.event),
      { matchKey } = input(privateForecastRequestSchema, ctx.body);
    const scope = await freshScope(ctx.db, ctx, event, true);
    const prior = await existing(ctx.db, scope.teamNumber, matchKey, event);
    if (prior) {
      await freshScope(ctx.db, ctx, event, true);
      return prior;
    }
    const { tournament, matches } = await listMatches(ctx.db, event),
      now = new Date();
    const target = matches.find((m) => m.key === matchKey),
      targetLineup = target && lineup(target);
    if (
      tournament.seasonYear !== 2026 ||
      !tournament.officialDataUpdatedAt ||
      tournament.officialDataUpdatedAt > now ||
      !target ||
      !targetLineup ||
      !canCapture(target, now)
    )
      throw new HttpError(
        409,
        "NOT_PREMATCH",
        "A confirmed future 2026 qualification match is required",
      );
    const completed = matches.filter(
      (m) =>
        m.status === "COMPLETED" &&
        m.actualTime &&
        m.postResultTime &&
        m.actualTime <= m.postResultTime &&
        m.postResultTime < now &&
        m.alliances.length === 2 &&
        m.alliances.every((a) => a.score != null && a.score >= 0),
    );
    const eligibleKeys = new Set(completed.map((m) => m.key));
    const slots = await ctx.db.teamMatchData.findMany({
      where: {
        tournamentKey: event,
        teamNumber: { in: targetLineup.map((s) => s.teamNumber) },
        matchKey: { in: [...eligibleKeys] },
        matchType: "QUALIFICATION",
        OR: [{ disqualified: false }, { disqualified: null }],
      },
      select: {
        key: true,
        teamNumber: true,
        robotBuildId: true,
        matchKey: true,
        match: { select: { postResultTime: true } },
      },
      orderBy: [{ match: { postResultTime: "desc" } }, { key: "asc" }],
      take: 1001,
    });
    if (slots.length > 1000)
      throw new HttpError(
        413,
        "TOO_MANY_MATCHES",
        "The event history exceeds the forecast limit",
      );
    const selected = targetLineup.map((s) =>
      slots
        .filter(
          (r) =>
            r.teamNumber === s.teamNumber && r.robotBuildId === s.robotBuildId,
        )
        .slice(0, 16)
        .map((r) => r.key),
    );
    if (selected.some((s) => s.length < 2))
      throw new HttpError(
        422,
        "INSUFFICIENT_DATA",
        "At least two prior official qualifications per robot are needed",
      );
    const data = await analyze(scope, {
      teams: targetLineup.map((s) => s.teamNumber),
      metrics: ["totalPoints"],
      season: 2026,
      gameVersion: 1,
      timeline: true,
      matchKeys: selected.flat(),
      sources: { teamNumbers: [scope.teamNumber], tournamentKeys: [event] },
    });
    const observations = targetLineup.map((s, i) => {
      const allowed = new Set(selected[i]);
      const values = new Map<string, number>();
      for (const row of data.teams[String(s.teamNumber)]?.timeline ?? []) {
        const metric = row.metrics.totalPoints;
        const value = metric?.value;
        if (
          allowed.has(row.matchKey) &&
          row.tournamentKey === event &&
          (metric?.samples ?? 0) > 0 &&
          typeof value === "number" &&
          Number.isFinite(value) &&
          value >= 0
        )
          values.set(row.matchKey, value);
      }
      const samples = [...values.values()];
      return {
        matches: samples.length,
        mean: samples.length
          ? samples.reduce((sum, x) => sum + x, 0) / samples.length
          : 0,
      };
    });
    if (observations.some((x) => x.matches < 2))
      throw new HttpError(
        422,
        "INSUFFICIENT_DATA",
        "At least two eligible own-team scouting observations per robot are needed",
      );
    return ctx.db.$transaction(
      async (tx) => {
        // Final authority and official lineup checks; a team switch cannot publish another team's snapshot.
        await tx.$queryRaw`SELECT id FROM "User" WHERE id=${scope.userId} FOR SHARE`;
        const latest = await freshScope(tx, ctx, event, true);
        if (latest.teamNumber !== scope.teamNumber)
          throw new HttpError(
            409,
            "TEAM_CONTEXT_CHANGED",
            "Your active team changed",
          );
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${kind + ":" + scope.teamNumber + ":" + matchKey}))::text`;
        const existingRow = await existing(
          tx,
          scope.teamNumber,
          matchKey,
          event,
        );
        if (existingRow) return existingRow;
        await tx.$queryRaw`SELECT key FROM "Match" WHERE key=${matchKey} FOR SHARE`;
        await tx.$queryRaw`SELECT key FROM "TeamMatchData" WHERE "matchKey"=${matchKey} FOR SHARE`;
        const current = await tx.match.findFirst({
          where: {
            key: matchKey,
            tournamentKey: event,
            competitionLevel: "QUALIFICATION",
          },
          select,
        });
        const captureTime = new Date();
        if (
          !current ||
          !canCapture(current, captureTime) ||
          !sameLineup(targetLineup, lineup(current) ?? [])
        )
          throw new HttpError(
            409,
            "NOT_PREMATCH",
            "Official match timing or lineup changed while computing the forecast",
          );
        const snapshot = privateForecastSnapshotSchema.parse({
          event,
          matchKey,
          label: "Q" + current.matchNumber,
          method: "lovat-own-team-match-average-v1",
          capturedAt: captureTime.toISOString(),
          lineup: targetLineup.map((s, i) => ({
            ...s,
            matches: observations[i].matches,
          })),
          redEstimate: observations.slice(0, 3).reduce((s, x) => s + x.mean, 0),
          blueEstimate: observations.slice(3).reduce((s, x) => s + x.mean, 0),
        });
        await tx.dashboardResource.create({
          data: {
            teamNumber: scope.teamNumber,
            kind,
            id: matchKey,
            ownerId: scope.userId,
            private: false,
            revision: randomUUID(),
            payload: snapshot,
          },
        });
        return new Reply(snapshot, 201);
      },
      { isolationLevel: "ReadCommitted" },
    );
  });
}
