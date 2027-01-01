import { z } from "zod";

const key = z.string().min(1).max(150);
const positive = z.number().int().positive().max(2147483647);
const timestamp = z.iso.datetime();
const score = z.number().finite().nonnegative();
export const privateForecastSnapshotSchema = z
  .object({
    event: key,
    matchKey: key,
    label: z.string().min(1).max(40),
    method: z.literal("lovat-own-team-match-average-v1"),
    capturedAt: timestamp,
    lineup: z
      .array(
        z.object({
          teamNumber: positive,
          robotBuildId: z.string().min(1).max(256).nullable(),
          matches: z.number().int().min(2).max(16),
        }),
      )
      .length(6),
    redEstimate: score,
    blueEstimate: score,
  })
  .strict();
export const privateForecastRequestSchema = z
  .object({ matchKey: key })
  .strict();
export const privateForecastHistorySchema = z
  .object({
    event: key,
    teamNumber: positive,
    season: z.number().int(),
    candidates: z
      .array(
        z.object({ matchKey: key, label: z.string(), scheduledAt: timestamp }),
      )
      .max(1000),
    rows: z
      .array(
        z.object({
          snapshot: privateForecastSnapshotSchema,
          status: z.enum([
            "pending",
            "scored",
            "lineup_changed",
            "capture_not_before_start",
            "official_timing_missing",
            "not_available",
          ]),
          actualRed: score.nullable(),
          actualBlue: score.nullable(),
        }),
      )
      .max(1000),
  })
  .strict();
export type PrivateForecastSnapshot = z.infer<
  typeof privateForecastSnapshotSchema
>;
export type PrivateForecastHistory = z.infer<
  typeof privateForecastHistorySchema
>;
