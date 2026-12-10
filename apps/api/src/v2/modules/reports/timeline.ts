import { eventActions } from "@lovat/api";
import { rules2026 } from "@lovat/games/2026";
import {
  operations,
  TimelineItem,
  type OperationOutput,
} from "@lovat/contracts";
import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { z } from "zod";
import type { Authorizer } from "../../platform/authorization.js";
import { canonical, digest } from "../../platform/crypto.js";
import { transaction, type Database } from "../../platform/database.js";
import { cursorCodec } from "../../platform/http.js";
import { fail } from "../../platform/problem.js";
import type { ProjectionCache } from "../../platform/projection-cache.js";
import { session, type RouteBinding } from "../../platform/routes.js";
import { reportCaptureRevision, visibleReport } from "./source.js";

const capturedEvents = z.object({ events: z.array(z.unknown()).max(10000) });
type Item = OperationOutput<"reports.timeline">["items"][number];

const projectionSchema = Type.Object(
  {
    timingStatus: operations["reports.timeline"].output.properties.timingStatus,
    items: Type.Array(TimelineItem, { maxItems: 10000 }),
  },
  { additionalProperties: false },
);
type Projection = Static<typeof projectionSchema>;

export function reportTimeline(
  db: Database,
  authorizer: Authorizer,
  revisionKey: string,
  cache?: ProjectionCache,
): RouteBinding {
  const cursor = cursorCodec(revisionKey);
  return {
    operationId: "reports.timeline",
    authentication: "session",
    queries: ["cursor", "limit"],
    validator: true,
    async handle(context) {
      const state = session(context);
      const reportId = context.params.reportId;
      const limit = Number(context.query.limit ?? 50);
      if (
        !/^\d{1,3}$/.test(context.query.limit ?? "50") ||
        limit < 1 ||
        limit > 100
      )
        fail(400, "invalid_query");
      return transaction(db, async (tx) => {
        await authorizer.lockCurrent(tx, state);
        const source = await visibleReport(tx, state, reportId);
        const standard =
          source.kind === "legacy"
            ? source.season === 2026 || source.season === null
            : source.gameVersion === "frc-2026:v1";
        const capture = capturedEvents.safeParse(source.captured);
        const stored =
          source.kind === "legacy"
            ? await tx.event.findMany({
                where: { scoutReportUuid: source.uuid },
                orderBy: [
                  { captureSequence: "asc" },
                  { time: "asc" },
                  { eventUuid: "asc" },
                ],
                select: { action: true, captureSequence: true, time: true },
                take: 10001,
              })
            : [];
        if (stored.length > 10000) fail(503, "projection_too_large");
        const ordered =
          stored.length > 0 &&
          stored.every((event, index) => event.captureSequence === index);
        const events = ordered
          ? stored.map((event) => ({
              type: event.action,
              elapsedMs: event.time * 1000,
            }))
          : capture.success
            ? capture.data.events.map((value) => {
                if (standard && Array.isArray(value)) {
                  return {
                    type:
                      typeof value[1] === "number"
                        ? eventActions[value[1]]
                        : undefined,
                    elapsedMs:
                      typeof value[0] === "number" ? value[0] * 1000 : null,
                  };
                }
                if (!value || typeof value !== "object")
                  return { elapsedMs: null };
                const event = value as { type?: unknown; elapsedMs?: unknown };
                return {
                  type:
                    typeof event.type === "string" &&
                    /^[A-Za-z0-9_.:-]{1,80}$/.test(event.type)
                      ? event.type
                      : undefined,
                  elapsedMs:
                    typeof event.elapsedMs === "number"
                      ? event.elapsedMs
                      : null,
                };
              })
            : stored.map((event) => ({
                type: event.action,
                elapsedMs: event.time * 1000,
              }));
        const captureRevision = reportCaptureRevision(source);
        const timelineRevision = digest(canonical([captureRevision, events]));
        const project = (): Projection => {
          let last: number | null = null;
          const items: Item[] = events.map((event, sequence) => {
            const elapsedMs = Number.isFinite(event.elapsedMs)
              ? event.elapsedMs
              : null;
            const known =
              standard &&
              (eventActions as readonly string[]).includes(event.type ?? "");
            const anomalies: Item["anomalies"] = [];
            if (elapsedMs === null) anomalies.push("missing_time");
            else {
              if (elapsedMs < 0) anomalies.push("clock_before_start");
              if (last !== null && elapsedMs < last)
                anomalies.push("clock_out_of_order");
              last = elapsedMs;
            }
            if (!known) anomalies.push("unknown_type");
            return {
              reportEventId: digest(canonical([reportId, sequence])),
              sequence,
              eventType: event.type ?? "unknown",
              elapsedMs,
              phaseId:
                standard && elapsedMs !== null && elapsedMs >= 0
                  ? elapsedMs <= rules2026.autoEnd * 1000
                    ? "auto"
                    : elapsedMs <= rules2026.climbClockEnd * 1000
                      ? "teleop"
                      : "buffer"
                  : null,
              label: known
                ? event
                    .type!.replaceAll("_", " ")
                    .toLowerCase()
                    .replace(/^./, (c) => c.toUpperCase())
                : "Unknown event",
              rendering: known ? "known" : "unknown",
              anomalies,
            };
          });
          const timingStatus = items.every((item) => item.elapsedMs === null)
            ? "unavailable"
            : (!ordered && !capture.success) ||
                items.some((item) =>
                  item.anomalies.some((anomaly) => anomaly !== "unknown_type"),
                )
              ? "partial"
              : "available";
          return { items, timingStatus };
        };
        const { items, timingStatus } = cache
          ? await cache.read(
              "report-timeline-v1",
              canonical([
                state.workspace!.id,
                reportId,
                timelineRevision,
                source.gameVersion,
                standard,
                ordered,
                capture.success,
              ]),
              (value): value is Projection =>
                Value.Check(projectionSchema, value),
              project,
            )
          : project();
        const binding = digest(
          canonical([state.identityId, state.workspace?.id, reportId, limit]),
        );
        let start = 0;
        if (context.query.cursor) {
          const saved = cursor.decode<{
            binding: string;
            revision: string;
            next: number;
          }>(context.query.cursor);
          if (
            saved.binding !== binding ||
            !Number.isInteger(saved.next) ||
            saved.next <= 0
          )
            fail(400, "invalid_cursor");
          if (saved.revision !== timelineRevision || saved.next >= items.length)
            fail(409, "cursor_expired");
          start = saved.next;
        }
        return {
          data: {
            reportId,
            captureRevision,
            seasonDefinitionVersion: source.gameVersion,
            timingStatus,
            items: items.slice(start, start + limit),
            nextCursor:
              start + limit < items.length
                ? cursor.encode({
                    binding,
                    revision: timelineRevision,
                    next: start + limit,
                  })
                : null,
          },
          generatedAt: source.submittedAt.toISOString(),
          dataRevision: timelineRevision,
        };
      });
    },
  };
}
