import { AllianceColor } from "./AllianceColor";
import { matchIdentitySchema } from "./match";
import { z } from "zod";

export const privateAnswersSchema = z.object({
  revision: z.string().uuid(),
  answers: z.record(
    z.string(),
    z.union([z.string(), z.number(), z.array(z.string())]),
  ),
});
export type PrivateAnswers = z.infer<typeof privateAnswersSchema>;

export const scoutReportMetaSchema = z.object({
  scouterUUID: z.string(),
  matchIdentity: matchIdentitySchema,
  teamNumber: z.number(),
  allianceColor: z.nativeEnum(AllianceColor),
  collection: z
    .object({
      sourceTeamNumber: z.number(),
      postMatch: privateAnswersSchema.optional(),
      endTime: z.number().optional(),
      trainingAttemptUuid: z.string().uuid().optional(),
      trainingSessionUuid: z.string().uuid().optional(),
    })
    .optional(),
});

export type ScoutReportMeta = z.infer<typeof scoutReportMetaSchema>;
