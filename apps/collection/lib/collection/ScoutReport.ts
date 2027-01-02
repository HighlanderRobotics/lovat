import * as game from "@lovat/games/2026";
import { z } from "zod";

export const scoutReportEventSchema = z.union([
  z.tuple([z.number(), z.number(), z.number()]),
  z.tuple([z.number(), z.number(), z.number(), z.number()]),
]);

/**
 * [time (seconds), event/action enum, position enum, quantity?]
 * 4th field is quantity (e.g., fuel scored/fed), specified in stop events
 */
export type ScoutReportEvent = z.infer<typeof scoutReportEventSchema>;

// String enum values for the spec
export const MatchTypeString = z.enum(game.matchType);
export const MobilityString = z.enum(game.mobility);
export const RobotRoleString = z.enum(game.robotRoles);
export const AutoClimbString = z.enum(game.autoClimb);
export const IntakeTypeString = z.enum(game.intakeType);
export const FeederTypeString = z.enum(game.feederTypes);
export const BeachedString = z.enum(game.beached);
export const EndgameClimbString = z.enum(game.endgameClimb);

export const scoutReportSchema = z.object({
  appVersion: z.string().optional(),
  uuid: z.string(),
  tournamentKey: z.string(),
  matchType: MatchTypeString,
  matchNumber: z.number(),
  startTime: z.number(),
  teamNumber: z.number(),
  notes: z.string(),
  noShow: z.boolean().optional(),
  robotBrokeDescription: z.string().nullable(),
  robotRoles: z.array(RobotRoleString),
  mobility: MobilityString,
  disrupts: z.boolean(),
  accuracy: z.number().or(z.null()),
  autoClimb: AutoClimbString,
  intakeType: IntakeTypeString,
  feederTypes: z.array(FeederTypeString),
  beached: BeachedString,
  defenseEffectiveness: z.number(),
  scoresWhileMoving: z.boolean(),
  endgameClimb: EndgameClimbString,
  driverAbility: z.number(),
  scouterUuid: z.string(),
  events: z.array(scoutReportEventSchema),
});

export type ScoutReport = z.infer<typeof scoutReportSchema>;
