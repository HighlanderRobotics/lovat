import { Router } from "express";
import { requireAuth } from "../../lib/middleware/requireAuth.js";
import { addScoutReport } from "../../handler/collection/addScoutReport.js";
import { deleteScoutReport } from "../../handler/manager/scoutreports/deleteScoutReport.js";
import { getScoutReportFlag } from "../../handler/manager/scoutreports/getScoutReportFlag.js";
import { getScoutReport } from "../../handler/manager/scoutreports/getScoutReport.js";
import { getReportScreening } from "../../handler/manager/scoutreports/getReportScreening.js";
import { setScoutReportFlag } from "../../handler/manager/scoutreports/setScoutReportFlag.js";
import { registry } from "../../lib/openapi.js";
import { z } from "zod";

import {
  EventSchema,
  ScoutReportSchema as PrismaScoutReportSchema,
} from "../../lib/prisma-zod.js";
import { requireVerifiedTeam } from "../../lib/middleware/requireVerifiedTeam.js";

const ScoutReportCreateSchema = z.object({
  uuid: z.string(),
  tournamentKey: z.string(),
  matchType: z.enum(["QUALIFICATION", "ELIMINATION", "PRACTICE"]),
  matchNumber: z.number().int(),
  startTime: z.number().int(),
  notes: z.string(),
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
  method: "get",
  path: "/v1/manager/scoutreports/{uuid}/flag",
  security: [{ bearerAuth: [] }],
  tags: ["Manager - Scout Reports"],
  summary: "Get your flag on a scout report",
  request: { params: z.object({ uuid: z.string().min(1) }) },
  responses: {
    200: {
      description: "Whether the caller flagged the report",
      content: {
        "application/json": { schema: z.object({ flagged: z.boolean() }) },
      },
    },
    400: { description: "Invalid report parameter" },
    401: { description: "Authentication required or no team assigned" },
    403: { description: "Team is not verified" },
    404: { description: "Report not found or outside allowed sources" },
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

registry.registerPath({
  method: "get",
  path: "/v1/manager/scoutreports/screening/{tournamentKey}",
  tags: ["Manager - Scout Reports"],
  security: [{ bearerAuth: [] }],
  summary:
    "List your team's system flags and review suggestions without casting votes",
  request: { params: z.object({ tournamentKey: z.string().min(1) }) },
  responses: {
    200: {
      description:
        "Current screening reasons for visible reports from your own team",
      content: {
        "application/json": {
          schema: z.object({
            items: z.array(
              z.object({
                uuid: z.string(),
                teamNumber: z.number().int(),
                matchType: z.string(),
                matchNumber: z.number().int(),
                reliability: z.enum(["UNVERIFIED", "FLAGGED_SYSTEM"]),
                recommendation: z.enum(["SYSTEM", "REVIEW"]),
                reasons: z.array(z.string()),
              }),
            ),
          }),
        },
      },
    },
    400: { description: "Missing tournament" },
    401: { description: "Authentication required" },
    403: { description: "Verified team and scouting lead required" },
  },
});

const router = Router();

router.post("/", addScoutReport);

router.use(requireAuth, requireVerifiedTeam);

router.post("/setflag/:report", setScoutReportFlag);
router.get("/screening/:tournamentKey", getReportScreening);

router.get("/:uuid/flag", getScoutReportFlag);
router.get("/:uuid", getScoutReport);
router.delete("/:uuid", deleteScoutReport);

export default router;
