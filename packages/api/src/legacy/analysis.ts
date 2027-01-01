import { z } from "zod";
import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";

export function registerAnalysisPaths(registry: OpenAPIRegistry) {
  const AlliancePathPosition = z.object({
    location: z.number(),
    event: z.number(),
    time: z.number().optional(),
  });
  const AlliancePath = z.object({
    positions: z.array(AlliancePathPosition),
    matches: z.array(
      z.object({ matchKey: z.string(), tournamentName: z.string() }),
    ),
    score: z.array(z.number()),
    frequency: z.number(),
    maxScore: z.number(),
  });
  const AllianceTeam = z.object({
    team: z.number(),
    role: z.number(),
    averagePoints: z.number(),
    fuelScored: z.number().nullable().optional(),
    defenseSeconds: z.number().nullable().optional(),
    paths: z.array(AlliancePath),
  });
  const AllianceResponseSchema = z.object({
    totalPoints: z.number(),
    teams: z.array(AllianceTeam),
    l1StartTime: z.array(z.number().nullable()).length(3),
    l2StartTime: z.array(z.number().nullable()).length(3),
    l3StartTime: z.array(z.number().nullable()).length(3),
    totalFuelOutputted: z.number(),
    totalBallThroughput: z.number(),
  });
  const MatchPredictionResponseSchema = z.union([
    z.object({
      red1: z.number(),
      red2: z.number(),
      red3: z.number(),
      blue1: z.number(),
      blue2: z.number(),
      blue3: z.number(),
      redWinning: z.number(),
      blueWinning: z.number(),
      winningAlliance: z.number(),
      redAlliance: AllianceResponseSchema,
      blueAlliance: AllianceResponseSchema,
    }),
    z.object({ error: z.literal("not enough data") }),
  ]);
  const PicklistEntrySchema = z.object({
    team: z.number(),
    result: z.number().nullable(),
    breakdown: z.array(z.object({ type: z.string(), result: z.number() })),
    unweighted: z.array(z.object({ type: z.string(), result: z.number() })),
    flags: z.array(z.object({ type: z.string(), result: z.number() })),
  });
  registry.registerPath({
    method: "get",
    path: "/v1/analysis/pitdisplay",
    tags: ["Analysis"],
    summary: "Public pit display data for a team/event",
    request: {
      query: z.object({
        team: z.coerce.number().int(),
        tournamentKey: z.string(),
        topTeamCount: z.coerce.number().int(),
        teamsAboveCount: z.coerce.number().int(),
      }),
    },
    responses: {
      200: {
        description: "Pit display payload",
        content: { "application/json": { schema: z.any() } },
      },
      400: { description: "Invalid parameters" },
      500: { description: "Error generating display" },
    },
  });
  registry.registerPath({
    method: "get",
    path: "/v1/analysis/alliance",
    tags: ["Analysis"],
    summary: "Alliance analysis for three teams",
    request: {
      query: z.object({
        teamOne: z.coerce.number().int(),
        teamTwo: z.coerce.number().int(),
        teamThree: z.coerce.number().int(),
      }),
    },
    responses: {
      200: {
        description: "Alliance composition and metrics",
        content: { "application/json": { schema: AllianceResponseSchema } },
      },
      400: { description: "Invalid parameters" },
      500: { description: "Internal server error" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/analysis/matchprediction",
    tags: ["Analysis"],
    summary: "Predict match outcome for two alliances",
    request: {
      query: z.object({
        red1: z.coerce.number().int(),
        red2: z.coerce.number().int(),
        red3: z.coerce.number().int(),
        blue1: z.coerce.number().int(),
        blue2: z.coerce.number().int(),
        blue3: z.coerce.number().int(),
      }),
    },
    responses: {
      200: {
        description: "Prediction and alliance details",
        content: {
          "application/json": { schema: MatchPredictionResponseSchema },
        },
      },
      400: { description: "Invalid parameters" },
      401: { description: "Unauthorized" },
      500: { description: "Internal server error" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/analysis/qualrankingprediction",
    tags: ["Analysis"],
    summary: "Predict qual ranking for a tournament",
    request: {
      query: z.object({
        tournamentKey: z.string(),
        match: z.string().optional(),
        outcome: z.enum(["red", "blue", "tie"]).optional(),
        details: z
          .literal("true")
          .optional()
          .describe(
            "Return the 2026 match-level simulation input without applying any scenario",
          ),
      }),
    },
    responses: {
      200: {
        description:
          "Qual ranking prediction or RankSim match-level data when details=true",
        content: {
          "application/json": {
            schema: z.union([
              z.array(z.any()),
              z.object({
                season: z.literal(2026),
                eventId: z.string(),
                matches: z.array(z.any()),
              }),
            ]),
          },
        },
      },
      400: { description: "Invalid parameters" },
      401: { description: "Unauthorized" },
      500: { description: "Internal server error" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/analysis/picklist",
    tags: ["Analysis"],
    summary: "Compute picklist rankings for a tournament",
    request: {
      query: z.object({
        tournamentKey: z.string().optional(),
        flags: z.string().optional(),
        customWeights: z
          .string()
          .optional()
          .describe(
            "JSON array of authorized event-scoped form metric IDs and weights; unobserved teams have null scores.",
          ),
        stage: z.string().optional(),
        totalPoints: z.coerce.number().optional(),
        autoPoints: z.coerce.number().optional(),
        teleopPoints: z.coerce.number().optional(),
        driverAbility: z.coerce.number().optional(),
        climbResult: z.coerce.number().optional(),
        autoClimb: z.coerce.number().optional(),
        defenseEffectiveness: z.coerce.number().optional(),
        contactDefenseTime: z.coerce.number().optional(),
        campingDefenseTime: z.coerce.number().optional(),
        totalDefensiveTime: z.coerce.number().optional(),
        totalFuelThroughput: z.coerce.number().optional(),
        totalFuelFed: z.coerce.number().optional(),
        feedingRate: z.coerce.number().optional(),
        scoringRate: z.coerce.number().optional(),
        estimatedSuccessfulFuelRate: z.coerce.number().optional(),
        estimatedTotalFuelScored: z.coerce.number().optional(),
      }),
    },
    responses: {
      200: {
        description: "Picklist ranking results",
        content: {
          "application/json": {
            schema: z.object({
              teams: z.array(PicklistEntrySchema),
              customWeightsApplied: z.array(z.string()).optional(),
            }),
          },
        },
      },
      400: { description: "Invalid parameters" },
      500: { description: "Internal server error" },
    },
    security: [{ bearerAuth: [] }],
  });
}
