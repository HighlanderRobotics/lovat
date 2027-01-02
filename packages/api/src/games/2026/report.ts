import {
  eventActions,
  eventPositions,
  quantityRequired,
  matchType,
  robotRoles,
  mobility,
  climbPosition,
  climbSide,
  beached,
  feederTypes,
  intakeType,
  autoClimb,
  endgameClimb,
} from "@lovat/games/2026";
export { eventActions, eventPositions } from "@lovat/games/2026";
import { z } from "zod";

import { timestampSchema } from "../../common.js";
export { timestampSchema } from "../../common.js";
export const eventTupleSchema = z
  .union([
    z.tuple([z.number().nonnegative(), z.number().int(), z.number().int()]),
    z.tuple([
      z.number().nonnegative(),
      z.number().int(),
      z.number().int(),
      z.number().int().nonnegative(),
    ]),
  ])
  .superRefine((event, ctx) => {
    const action = eventActions[event[1]];
    if (!action || !eventPositions[event[2]]) {
      ctx.addIssue({
        code: "custom",
        message: "Unknown event action or position.",
      });
    }
    if (
      quantityRequired.some((required) => required === action) &&
      event[3] === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Scoring and feeding stop events require a quantity.",
      });
    }
  });

// Existing Collection report fields, independent of Prisma and server imports.
export const reportSchema = z.object({
  uuid: z.uuid(),
  scouterUuid: z.uuid(),
  tournamentKey: z.string().min(1),
  matchType: z.enum(matchType),
  matchNumber: z.number().int().positive(),
  teamNumber: z.number().int().positive(),
  startTime: timestampSchema,
  notes: z.string(),
  noShow: z.boolean().optional(),
  robotRoles: z.array(z.enum(robotRoles)),
  mobility: z.enum(mobility),
  climbPosition: z.enum(climbPosition).optional(),
  climbSide: z.enum(climbSide).optional(),
  beached: z.enum(beached),
  feederTypes: z.array(z.enum(feederTypes)),
  intakeType: z.enum(intakeType),
  robotBrokeDescription: z.string().nullable().optional(),
  driverAbility: z.number().int(),
  accuracy: z.number().int().nullable().optional(),
  disrupts: z.boolean(),
  defenseEffectiveness: z.number().int(),
  scoresWhileMoving: z.boolean(),
  autoClimb: z.enum(autoClimb),
  endgameClimb: z.enum(endgameClimb),
  appVersion: z.string().optional(),
  events: z.array(eventTupleSchema),
});

export type ReportSubmission = z.infer<typeof reportSchema>;
export type EventTuple = z.infer<typeof eventTupleSchema>;

export const gameData2026Schema = reportSchema
  .omit({
    uuid: true,
    scouterUuid: true,
    tournamentKey: true,
    matchType: true,
    matchNumber: true,
    teamNumber: true,
    startTime: true,
  })
  .extend({
    notes: z.string().max(50000),
    robotBrokeDescription: z.string().max(50000).nullable().optional(),
    events: z.array(eventTupleSchema).max(10000),
  })
  .strict();
