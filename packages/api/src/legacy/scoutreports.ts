import {
  reportReviewCommand,
  reportReviewSnapshot,
  reportReviewSaveResult,
} from "../reportReview.js";
import { z } from "zod";
import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import {
  EventSchema,
  ScoutReportSchema as PrismaScoutReportSchema,
} from "./models.js";

export function registerScoutreportsPaths(registry: OpenAPIRegistry) {
  registry.registerPath({
    method: "get",
    path: "/v1/manager/scoutreports/{uuid}/review",
    security: [{ bearerAuth: [] }],
    tags: ["Manager - Scout Reports"],
    summary:
      "Read own-team report review history and preserved capture evidence",
    request: {
      params: z.object({ uuid: z.string() }),
      query: z.object({
        skip: z.coerce.number().int().nonnegative().optional(),
      }),
    },
    responses: {
      200: {
        description:
          "Source-scoped review history; corrections do not change analysis",
        content: { "application/json": { schema: reportReviewSnapshot } },
      },
      403: { description: "Verified scouting lead required" },
      404: { description: "Report not found or outside selected sources" },
    },
  });
  registry.registerPath({
    method: "put",
    path: "/v1/manager/scoutreports/{uuid}/review",
    security: [{ bearerAuth: [] }],
    tags: ["Manager - Scout Reports"],
    summary: "Append an audited correction annotation with a reason",
    request: {
      params: z.object({ uuid: z.string() }),
      headers: z.object({
        "if-match": z.string(),
        "idempotency-key": z.uuid(),
      }),
      body: {
        content: { "application/json": { schema: reportReviewCommand } },
      },
    },
    responses: {
      200: {
        description: "Annotation recorded; raw capture remains unchanged",
        content: { "application/json": { schema: reportReviewSaveResult } },
      },
      400: { description: "Invalid review" },
      403: { description: "Verified scouting lead required" },
      404: { description: "Report or event not found within selected sources" },
      409: { description: "Idempotency or active-team conflict" },
      412: { description: "Review changed on another device" },
      428: { description: "If-Match required" },
    },
  });
  const ScoutReportCreateSchema = z.object({
    uuid: z.string(),
    tournamentKey: z.string(),
    matchType: z.enum(["QUALIFICATION", "ELIMINATION", "PRACTICE"]),
    matchNumber: z.number().int(),
    startTime: z.number().int(),
    notes: z.string(),
    noShow: z.boolean().optional(),
    robotRoles: z.array(
      z.enum(["CYCLING", "SCORING", "FEEDING", "DEFENDING", "IMMOBILE"]),
    ),
    mobility: z.enum(["TRENCH", "BUMP", "BOTH", "NONE"]),
    climbPosition: z.enum(["SIDE", "MIDDLE"]).optional(),
    climbSide: z.enum(["FRONT", "BACK"]).optional(),
    beached: z.enum(["ON_FUEL", "ON_BUMP", "BOTH", "NEITHER"]),
    feederTypes: z.array(z.enum(["CONTINUOUS", "STOP_TO_SHOOT", "DUMP"])),
    intakeType: z.enum(["GROUND", "OUTPOST", "BOTH", "NEITHER"]),
    robotBrokeDescription: z.string().nullable().optional(),
    driverAbility: z.number().int(),
    accuracy: z.number().int().optional(),
    disrupts: z.boolean(),
    defenseEffectiveness: z.number().int(),
    scoresWhileMoving: z.boolean(),
    autoClimb: z.enum(["NOT_ATTEMPTED", "FAILED", "SUCCEEDED"]),
    endgameClimb: z.enum(["NOT_ATTEMPTED", "FAILED", "L1", "L2", "L3"]),
    scouterUuid: z.string(),
    teamNumber: z.number().int(),
    events: z.array(
      z.tuple([
        z.number().int(), // time
        z.number().int(), // action index
        z.number().int(), // position index
        z.number().int().optional(), // points/quantity (optional)
      ]),
    ),
  });
  registry.registerPath({
    method: "post",
    path: "/v1/manager/scoutreports",
    tags: ["Manager - Scout Reports"],
    summary: "Create scout report",
    request: {
      body: {
        content: { "application/json": { schema: ScoutReportCreateSchema } },
      },
    },
    responses: {
      200: {
        description: "Created",
        content: { "text/plain": { schema: z.string() } },
      },
      400: { description: "Invalid request" },
      404: { description: "Match not found" },
      500: { description: "Server error" },
    },
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/scoutreports/{uuid}",
    security: [{ bearerAuth: [] }],
    tags: ["Manager - Scout Reports"],
    summary: "Get scout report",
    request: { params: z.object({ uuid: z.string() }) },
    responses: {
      200: {
        description: "Scout report and events",
        content: {
          "application/json": {
            schema: z.object({
              scoutReport: PrismaScoutReportSchema,
              events: z.array(EventSchema),
            }),
          },
        },
      },
      400: { description: "Invalid request" },
      404: { description: "Not found" },
      500: { description: "Server error" },
    },
  });
  registry.registerPath({
    method: "delete",
    path: "/v1/manager/scoutreports/{uuid}",
    security: [{ bearerAuth: [] }],
    tags: ["Manager - Scout Reports"],
    summary: "Delete scout report",
    request: { params: z.object({ uuid: z.string() }) },
    responses: {
      200: {
        description: "Deleted",
        content: { "text/plain": { schema: z.string() } },
      },
      400: { description: "Invalid request" },
      403: { description: "Forbidden" },
      404: { description: "Not found" },
      500: { description: "Server error" },
    },
  });
  registry.registerPath({
    method: "post",
    path: "/v1/manager/scoutreports/setflag/{report}",
    security: [{ bearerAuth: [] }],
    tags: ["Manager - Scout Reports"],
    summary: "Set or remove your flag on a scout report",
    request: {
      params: z.object({
        report: z.string().min(1),
      }),
      query: z.object({
        flag: z.enum(["true", "false"]),
      }),
    },
    responses: {
      200: {
        description: "Flag updated",
        content: {
          "application/json": {
            schema: z.object({
              flagged: z.boolean(),
              flagCount: z.number().int().nonnegative(),
            }),
          },
        },
      },
      400: { description: "Invalid report parameter or flag value" },
      401: { description: "Authentication required or no team assigned" },
      403: { description: "Team is not verified" },
      404: { description: "Report not found or outside allowed sources" },
      500: { description: "Server error" },
    },
  });
}
