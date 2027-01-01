import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@lovat/db";
import { reportReviewCommand, reportReviewEntry } from "@lovat/api";
import type {
  ReportReviewEntry,
  ReportReviewSnapshot,
  ReportReviewInput,
} from "@lovat/contracts";
import { HttpError } from "../../errors.js";
import {
  ServiceRouter,
  Reply,
  input,
  identifier,
  team,
  user,
  notFound,
  type Context,
} from "../../http/router.js";
import { sourceFilter } from "../reports.js";

const kind = "report-review"; // Deliberately not exposed by generic workspace CRUD.
const eventLimit = 500;
const historyLimit = 25;
const controlCharacters = /[\p{Cc}\p{Cs}]/u;

function decodeEntry(payload: unknown): ReportReviewEntry {
  const parsed = reportReviewEntry.safeParse(payload);
  if (!parsed.success)
    throw new HttpError(
      503,
      "REVIEW_UNAVAILABLE",
      "Review history is unavailable",
    );
  return parsed.data;
}

function validateText(command: ReportReviewInput) {
  const values = [
    command.reason,
    command.evidence ?? "",
    ...(typeof command.value === "string" ? [command.value] : []),
  ];
  if (
    values.some((value) =>
      controlCharacters.test(value.replace(/[\r\n\t]/g, "")),
    )
  )
    throw new HttpError(
      422,
      "INVALID_REVIEW",
      "Review text contains unsupported control characters",
    );
}

async function authorize(
  tx: Prisma.TransactionClient,
  ctx: Context,
  reportId: string,
) {
  // Recheck the actual user and its sources after taking the row lock. A scope
  // or A→B→A active-team change cannot authorize a stale review request.
  const previous = user(ctx),
    owner = team(ctx);
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${previous.id} FOR SHARE`;
  await tx.$queryRaw`SELECT "number" FROM "RegisteredTeam" WHERE "number" = ${owner} FOR SHARE`;
  const actor = await tx.user.findUnique({
    where: { id: previous.id },
    include: { team: { select: { emailVerified: true } } },
  });
  if (
    !actor ||
    actor.teamNumber !== owner ||
    actor.teamSwitchRevision !== (previous.teamSwitchRevision ?? 0)
  )
    throw new HttpError(
      409,
      "TEAM_CONTEXT_CHANGED",
      "Your active team changed. Reload your Dashboard.",
    );
  if (
    actor.role !== "SCOUTING_LEAD" ||
    !actor.team?.emailVerified ||
    ctx.session?.tokenType !== "jwt"
  )
    throw new HttpError(
      403,
      "SCOUTING_LEAD_REQUIRED",
      "A verified scouting lead is required",
    );
  const currentCtx = {
    ...ctx,
    session: { user: actor, tokenType: "jwt" as const },
  };
  const where = {
    AND: [
      sourceFilter(currentCtx),
      {
        uuid: reportId,
        scouter: { sourceTeamNumber: owner },
        teamMatchData: { tournament: { seasonYear: 2026 } },
      },
    ],
  } satisfies Prisma.ScoutReportWhereInput;
  const visible = await tx.scoutReport.findFirst({
    where,
    select: { uuid: true },
  });
  if (!visible) notFound("Report not found or outside your selected sources");
  // Prevent edits/deletion of the source report during our snapshot/write.
  await tx.$queryRaw`SELECT "uuid" FROM "ScoutReport" WHERE "uuid" = ${reportId} FOR SHARE`;
  const report = await tx.scoutReport.findFirst({
    where,
    select: {
      notes: true,
      robotBrokeDescription: true,
      autoClimb: true,
      endgameClimb: true,
      startTime: true,
      submittedAt: true,
      reliability: true,
      _count: { select: { flaggedBy: true } },
    },
  });
  if (!report) notFound("Report not found or outside your selected sources");
  return { owner, actor, report };
}

type Raw = Awaited<ReturnType<typeof authorize>>["report"];
export function capturedReviewValue(
  report: Pick<
    Raw,
    "notes" | "robotBrokeDescription" | "autoClimb" | "endgameClimb"
  >,
  command: ReportReviewInput,
  event?: { time: number; quantity: number | null; action: string },
) {
  if (command.field === "notes") return { originalValue: report.notes };
  if (command.field === "robotIssue")
    return { originalValue: report.robotBrokeDescription };
  if (command.field === "autoClimb") return { originalValue: report.autoClimb };
  if (command.field === "endgameClimb")
    return { originalValue: report.endgameClimb };
  if (command.field === "disposition") return { originalValue: null };
  if (!event) notFound("Capture event not found on this report");
  if (
    command.field === "eventQuantity" &&
    !["STOP_SCORING", "STOP_FEEDING", "INTAKE", "OUTTAKE"].includes(
      event.action,
    )
  )
    throw new HttpError(
      422,
      "INVALID_REVIEW",
      "This captured event does not support a quantity correction",
    );
  return {
    originalValue: command.field === "eventTime" ? event.time : event.quantity,
    eventAction: event.action,
  };
}

export function registerReportReview(router: ServiceRouter) {
  router.add(
    "GET",
    "/v1/manager/scoutreports/:uuid/review",
    "lead",
    async (ctx) => {
      const reportId = input(identifier, ctx.params.uuid);
      const skip = input(
        z.coerce.number().int().min(0).max(100000).default(0),
        ctx.query.skip,
      );
      return ctx.db.$transaction(async (tx) => {
        // Keep the revision and its immutable history page on the same snapshot.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(${team(ctx)})::text`;
        const { owner, report } = await authorize(tx, ctx, reportId);
        const [current, rows, events] = await Promise.all([
          tx.dashboardResource.findUnique({
            where: {
              teamNumber_kind_id: { teamNumber: owner, kind, id: reportId },
            },
            select: { revision: true },
          }),
          tx.dashboardResourceRevision.findMany({
            where: {
              teamNumber: owner,
              kind,
              resourceId: reportId,
              deleted: false,
            },
            skip,
            take: historyLimit + 1,
            orderBy: [{ createdAt: "desc" }, { commandId: "desc" }],
            select: { payload: true },
          }),
          tx.event.findMany({
            where: { scoutReportUuid: reportId },
            take: eventLimit + 1,
            orderBy: [{ time: "asc" }, { eventUuid: "asc" }],
            select: {
              eventUuid: true,
              action: true,
              position: true,
              time: true,
              quantity: true,
            },
          }),
        ]);
        const revision = current?.revision ?? "new";
        const data: ReportReviewSnapshot = {
          reportId,
          revision,
          sourceTeam: owner,
          observedAt: report.startTime.toISOString(),
          submittedAt: report.submittedAt?.toISOString() ?? null,
          reliability: report.reliability,
          flagCount: report._count.flaggedBy,
          raw: {
            notes: report.notes,
            robotIssue: report.robotBrokeDescription,
            autoClimb: report.autoClimb,
            endgameClimb: report.endgameClimb,
          },
          events: events.slice(0, eventLimit).map((event) => ({
            id: event.eventUuid,
            action: event.action,
            position: event.position,
            timeSeconds: event.time,
            quantity: event.quantity,
          })),
          eventsOmitted: events.length > eventLimit,
          history: rows
            .slice(0, historyLimit)
            .map((row) => decodeEntry(row.payload)),
          nextSkip: rows.length > historyLimit ? skip + historyLimit : null,
        };
        return new Reply(data, 200, {
          ETag: '"' + revision + '"',
          "Cache-Control": "no-store",
        });
      });
    },
  );
  router.add(
    "PUT",
    "/v1/manager/scoutreports/:uuid/review",
    "lead",
    async (ctx) => {
      const reportId = input(identifier, ctx.params.uuid);
      const command: ReportReviewInput = input(reportReviewCommand, ctx.body);
      validateText(command);
      const commandId = input(z.uuid(), ctx.headers["idempotency-key"]);
      const expected = ctx.headers["if-match"];
      if (typeof expected !== "string")
        throw new HttpError(
          428,
          "PRECONDITION_REQUIRED",
          "Reload before saving a review",
        );
      if (expected !== '"new"' && !/^"[a-fA-F0-9-]{36}"$/.test(expected))
        throw new HttpError(400, "INVALID_REQUEST", "Invalid review revision");
      const requestHash = createHash("sha256")
        .update(JSON.stringify({ kind, reportId, expected, command }))
        .digest("hex");
      const result = await ctx.db.$transaction(async (tx) => {
        const owner = team(ctx);
        // Reuse the workspace revision/idempotency lock; cross-resource key
        // reuse is rejected consistently with existing Dashboard mutations.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(${owner})::text`;
        const { actor, report } = await authorize(tx, ctx, reportId);
        const key = { teamNumber: owner, kind, id: reportId };
        const receipt = await tx.dashboardResourceRevision.findUnique({
          where: { teamNumber_commandId: { teamNumber: owner, commandId } },
        });
        if (receipt) {
          if (
            receipt.kind !== kind ||
            receipt.resourceId !== reportId ||
            receipt.actorId !== actor.id ||
            receipt.requestHash !== requestHash
          )
            throw new HttpError(
              409,
              "IDEMPOTENCY_MISMATCH",
              "This save key was already used for another change",
            );
          return decodeEntry(receipt.payload);
        }
        const current = await tx.dashboardResource.findUnique({
          where: { teamNumber_kind_id: key },
          select: { revision: true },
        });
        if (expected !== '"' + (current?.revision ?? "new") + '"')
          throw new HttpError(
            412,
            "REVISION_CONFLICT",
            "Review changed on another device. Reload before saving.",
          );
        const event =
          "eventId" in command
            ? await tx.event.findFirst({
                where: {
                  eventUuid: command.eventId,
                  scoutReportUuid: reportId,
                },
                select: { time: true, quantity: true, action: true },
              })
            : undefined;
        const captured = capturedReviewValue(
          report,
          command,
          event ?? undefined,
        );
        const entry: ReportReviewEntry = {
          revision: randomUUID(),
          field: command.field,
          ...("eventId" in command ? { eventId: command.eventId } : {}),
          ...captured,
          value: command.value,
          reason: command.reason,
          evidence: command.evidence ?? "",
          reviewer: actor.username?.trim() || "Scouting lead",
          reviewedAt: new Date().toISOString(),
        };
        const payload = input(reportReviewEntry, entry);
        await tx.dashboardResource.upsert({
          where: { teamNumber_kind_id: key },
          create: {
            ...key,
            ownerId: actor.id,
            private: true,
            revision: entry.revision,
            payload,
          },
          update: { revision: entry.revision, payload },
        });
        // Immutable revision is both our append-only audit and idempotency receipt.
        // Never update ScoutReport/GameReport/Event, or mark this annotation as verified.
        await tx.dashboardResourceRevision.create({
          data: {
            teamNumber: owner,
            commandId,
            kind,
            resourceId: reportId,
            actorId: actor.id,
            requestHash,
            revision: entry.revision,
            payload,
          },
        });
        return entry;
      });
      return new Reply({ revision: result.revision, entry: result }, 200, {
        ETag: '"' + result.revision + '"',
        "Cache-Control": "no-store",
      });
    },
  );
}
