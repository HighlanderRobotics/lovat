import { z } from "zod";

// Preserve TBA's published components; do not recalculate district totals or apply
// the current year's scoring rules to historical events.
const teamKey = z.string().regex(/^frc[1-9]\d{0,8}$/);
const eventKey = z.string().regex(/^\d{4}[a-z0-9]{1,96}$/);
const points = z.number().int();
const rank = z.number().int().nonnegative();
const components = z.object({
  qual_points: points,
  alliance_points: points,
  elim_points: points,
  award_points: points,
  total: points,
});
export const districtEventPoints = z
  .object({
    points: z.record(teamKey, components),
  })
  .nullable();
const eventContribution = components.extend({
  event_key: eventKey,
  district_cmp: z.boolean(),
});
const ranking = z.object({
  team_key: teamKey,
  rank: z.number().int().positive(),
  rookie_bonus: points,
  point_total: points,
  adjustments: points.optional(),
  other_bonus: points.optional(),
  event_points: z.array(eventContribution).max(100),
});
export const districtRankings = z
  .array(ranking)
  .max(10000)
  .refine(
    (rows) =>
      new Set(rows.map((row) => row.team_key)).size === rows.length &&
      rows.every(
        (row) =>
          new Set(row.event_points.map((event) => event.event_key)).size ===
          row.event_points.length,
      ),
    "Duplicate district ranking or event contribution",
  )
  .nullable();
const qualificationMethod = z.string().min(1).max(100);
export const districtAdvancement = z
  .object({
    teams: z
      .record(
        teamKey,
        z.object({
          dcmp: z.boolean(),
          cmp: z.boolean(),
          cmp_qualification: qualificationMethod.nullish(),
        }),
      )
      .nullable(),
    cutoffs: z
      .object({
        dcmp_original: rank,
        dcmp_effective: rank,
        dcmp_declines: z.array(teamKey).max(10000),
        cmp_original: rank,
        cmp_effective: rank,
        cmp_declines: z.array(teamKey).max(10000),
        cmp_qualification: z.record(teamKey, qualificationMethod).optional(),
      })
      .nullable(),
  })
  .nullable();

export const districtPointsResponse = z.object({
  eventKey: z.string().min(1).max(128),
  event: z.object({
    points: districtEventPoints,
    updatedAt: z.iso.datetime().nullable(),
  }),
  district: z
    .object({
      key: z.string(),
      name: z.string(),
      seasonYear: z.number().int(),
      rankings: districtRankings,
      rankingsUpdatedAt: z.iso.datetime().nullable(),
      advancement: districtAdvancement,
      advancementUpdatedAt: z.iso.datetime().nullable(),
    })
    .nullable(),
});
