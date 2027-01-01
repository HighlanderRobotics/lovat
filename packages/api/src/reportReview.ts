import { z } from "zod";

const text = z.string().max(5000);
const reason = z.string().trim().min(1).max(2000);
const evidence = z.string().trim().max(2000).optional();
const common = { reason, evidence };

export const reportReviewCommand = z.discriminatedUnion("field", [
  z.object({ ...common, field: z.literal("notes"), value: text }).strict(),
  z
    .object({
      ...common,
      field: z.literal("robotIssue"),
      value: text.nullable(),
    })
    .strict(),
  z
    .object({
      ...common,
      field: z.literal("autoClimb"),
      value: z.enum(["NOT_ATTEMPTED", "FAILED", "SUCCEEDED"]),
    })
    .strict(),
  z
    .object({
      ...common,
      field: z.literal("endgameClimb"),
      value: z.enum(["NOT_ATTEMPTED", "FAILED", "L1", "L2", "L3"]),
    })
    .strict(),
  z
    .object({
      ...common,
      field: z.literal("eventTime"),
      eventId: z.string().min(1).max(256),
      value: z.number().finite().min(0).max(300),
    })
    .strict(),
  z
    .object({
      ...common,
      field: z.literal("eventQuantity"),
      eventId: z.string().min(1).max(256),
      value: z.number().int().min(0).max(100000),
    })
    .strict(),
  z
    .object({
      ...common,
      field: z.literal("disposition"),
      value: z.enum(["reviewed_as_captured", "needs_rescout"]),
    })
    .strict(),
]);
export const reportReviewField = z.enum([
  "notes",
  "robotIssue",
  "autoClimb",
  "endgameClimb",
  "eventTime",
  "eventQuantity",
  "disposition",
]);
const value = z.union([z.string(), z.number().finite(), z.null()]);
export const reportReviewEntry = z
  .object({
    revision: z.uuid(),
    field: reportReviewField,
    eventId: z.string().optional(),
    eventAction: z.string().optional(),
    originalValue: value,
    value,
    reason: z.string(),
    evidence: z.string(),
    reviewer: z.string(),
    reviewedAt: z.iso.datetime(),
  })
  .strict();
export const reportReviewSnapshot = z
  .object({
    reportId: z.string(),
    revision: z.string(),
    sourceTeam: z.number().int().positive(),
    observedAt: z.iso.datetime(),
    submittedAt: z.iso.datetime().nullable(),
    reliability: z.string(),
    flagCount: z.number().int().nonnegative(),
    raw: z
      .object({
        notes: z.string(),
        robotIssue: z.string().nullable(),
        autoClimb: z.string(),
        endgameClimb: z.string(),
      })
      .strict(),
    events: z.array(
      z
        .object({
          id: z.string(),
          action: z.string(),
          position: z.string(),
          timeSeconds: z.number().finite(),
          quantity: z.number().int().nullable(),
        })
        .strict(),
    ),
    eventsOmitted: z.boolean(),
    history: z.array(reportReviewEntry),
    nextSkip: z.number().int().nonnegative().nullable(),
  })
  .strict();
export const reportReviewSaveResult = z
  .object({ revision: z.uuid(), entry: reportReviewEntry })
  .strict();
