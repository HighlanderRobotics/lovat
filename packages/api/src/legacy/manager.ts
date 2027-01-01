import { z } from "zod";
import { districtPointsResponse } from "../district-points.js";
import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { TeamMatchDataSchema, TeamSchema, TournamentSchema } from "./models.js";

export function registerManagerPaths(registry: OpenAPIRegistry) {
  const PaginationQuery = z.object({
    take: z.coerce.number().int().optional(),
    skip: z.coerce.number().int().optional(),
  });
  const MatchTeamSchema = z.object({
    number: z.number().int(),
    scouters: z.array(z.object({ name: z.string(), scouted: z.boolean() })),
    externalReports: z.number().int(),
  });
  const MatchSchema = z.object({
    matchNumber: z.number().int(),
    matchType: z.number().int(),
    scouted: z.boolean(),
    finished: z.boolean(),
    official: z
      .object({
        key: z.string(),
        level: z.enum([
          "QUALIFICATION",
          "EIGHTHFINAL",
          "QUARTERFINAL",
          "SEMIFINAL",
          "FINAL",
        ]),
        status: z.enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELED"]),
        observedAt: z.iso.datetime(),
        scheduledAt: z.iso.datetime().nullable(),
        predictedStartAt: z.iso.datetime().nullable(),
        actualStartAt: z.iso.datetime().nullable(),
        postResultAt: z.iso.datetime().nullable(),
      })
      .optional()
      .describe(
        "Official match timing, included only for includeForecastTiming=true when a provider match exists.",
      ),
    team1: MatchTeamSchema,
    team2: MatchTeamSchema,
    team3: MatchTeamSchema,
    team4: MatchTeamSchema,
    team5: MatchTeamSchema,
    team6: MatchTeamSchema,
  });
  const PracticeMatchSchema = z.object({
    matchNumber: z.number().int(),
    matchType: z.literal(2),
    scouted: z.boolean(),
    finished: z.literal(false),
    teams: z
      .array(MatchTeamSchema)
      .describe(
        "Publicly scheduled or visibly reported practice teams, sorted by team number; no alliance slots",
      ),
  });
  const ProfileSchema = z.object({
    id: z.string(),
    username: z.string().nullable(),
    email: z.string().email(),
    role: z.string(),
    teamContext: z.string().optional(),
    canLinkGoogle: z.literal(true).optional(),
    switchTeams: z
      .array(
        z.object({
          number: z.number().int(),
          name: z.string(),
          role: z.enum(["ANALYST", "SCOUTING_LEAD"]),
        }),
      )
      .optional(),
    team: z
      .object({
        team: z.object({
          number: z.number().int(),
          name: z.string().nullable(),
        }),
      })
      .nullable(),
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/upcoming-entered-tournaments",
    tags: ["Manager - Tournaments"],
    summary:
      "Next two future Blue Alliance events for the signed-in user's team",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Events in start-date order; week numbers start at one",
      },
      401: { description: "Unauthorized" },
      502: { description: "Blue Alliance event data unavailable" },
    },
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/teams",
    tags: ["Manager - Teams"],
    summary: "List teams with optional pagination and filter",
    request: {
      query: PaginationQuery.extend({ filter: z.string().optional() }),
    },
    responses: {
      200: {
        description: "Teams and total count",
        content: {
          "application/json": {
            schema: z.object({ teams: z.array(TeamSchema), count: z.number() }),
          },
        },
      },
      401: { description: "Unauthorized" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/tournaments",
    tags: ["Manager - Tournaments"],
    summary: "List tournaments with optional pagination and filter",
    request: {
      query: PaginationQuery.extend({ filter: z.string().optional() }),
    },
    responses: {
      200: {
        description: "Tournaments and total count",
        content: {
          "application/json": {
            schema: z.object({
              tournaments: z.array(TournamentSchema),
              count: z.number(),
            }),
          },
        },
      },
      401: { description: "Unauthorized" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/tournament/{tournament}/districtpoints",
    tags: ["Manager - Tournaments"],
    summary:
      "Stored event points, district rankings and published advancement snapshots from The Blue Alliance",
    request: { params: z.object({ tournament: z.string() }) },
    responses: {
      200: {
        description: "Provider snapshots; null indicates unavailable data",
        content: { "application/json": { schema: districtPointsResponse } },
      },
      401: { description: "Unauthorized" },
      404: { description: "Tournament not found" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/matches/{tournament}",
    tags: ["Manager - Matches"],
    summary: "List matches for a tournament",
    request: {
      params: z.object({ tournament: z.string() }),
      query: z.object({
        teams: z.string().optional(),
        includeForecastTiming: z
          .enum(["true", "false"])
          .optional()
          .describe(
            "Include the official match key, status and times plus server read timestamp for pre-match forecast capture.",
          ),
        includePractice: z
          .enum(["true", "false"])
          .optional()
          .describe(
            "Defaults to false. When true, append practice matches (matchType 2) with a teams array instead of team1–team6. Official scouting-shift numbering is unchanged.",
          ),
      }),
    },
    responses: {
      200: {
        description: "Formatted match list",
        content: {
          "application/json": {
            schema: z.array(z.union([MatchSchema, PracticeMatchSchema])),
          },
        },
      },
      400: { description: "Invalid parameters" },
      401: { description: "Unauthorized" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/checkmatch",
    tags: ["Manager - Matches"],
    summary: "Check if a match exists and if a team is in the match",
    request: {
      query: z.object({
        tournamentKey: z.string(),
        teamNumber: z.coerce.number().int(),
        matchNumber: z.coerce.number().int(),
        isElim: z
          .union([z.literal("true"), z.literal("false"), z.boolean()])
          .transform((value) => value === true || value === "true")
          .optional()
          .describe("Legacy match selector; provide this or matchType."),
        matchType: z
          .enum(["QUALIFICATION", "ELIMINATION", "PRACTICE"])
          .optional(),
      }),
    },
    responses: {
      200: {
        description: "Match data row and alliance",
        content: {
          "application/json": {
            schema: z.object({
              match: TeamMatchDataSchema,
              alliance: z.enum(["red", "blue"]).nullable(),
            }),
          },
        },
      },
      400: { description: "Invalid parameters" },
      404: { description: "Match not found" },
    },
    security: [],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/matchschedule/{tournament}",
    tags: ["Manager - Matches"],
    summary:
      "Fetch public match assignments for Collection, including scheduled practice matches",
    request: {
      params: z.object({ tournament: z.string().min(1) }),
      headers: z.object({ "x-team-code": z.string().min(1) }),
    },
    responses: {
      200: {
        description:
          "Official and publicly scheduled practice assignments, without private scouting data",
        content: {
          "application/json": {
            schema: z.object({
              tournamentKey: z.string(),
              matches: z.array(
                z.object({
                  matchNumber: z.number().int(),
                  matchType: z.union([
                    z.literal(0),
                    z.literal(1),
                    z.literal(2),
                  ]),
                  teams: z.array(
                    z.object({
                      number: z.number().int(),
                      alliance: z.enum(["red", "blue"]).nullable(),
                    }),
                  ),
                }),
              ),
            }),
          },
        },
      },
      400: { description: "Missing team code or tournament" },
      401: { description: "Invalid team code" },
      500: { description: "Unable to fetch schedule" },
    },
    security: [],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/profile",
    tags: ["Manager - Account"],
    summary: "Get current user profile",
    responses: {
      200: {
        description: "Profile",
        content: { "application/json": { schema: ProfileSchema.nullable() } },
      },
      401: { description: "Unauthorized" },
      409: {
        description:
          "Sign in using the original account provider (account linking required)",
      },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "post",
    path: "/v1/manager/team-switch",
    tags: ["Manager - Account"],
    summary:
      "Switch the globally active team for an operator-granted pilot account",
    request: {
      headers: z.object({ "X-Lovat-Team-Context": z.string() }),
      body: {
        content: {
          "application/json": {
            schema: z
              .object({
                teamNumber: z.union([z.literal(8033), z.literal(8433)]),
              })
              .strict(),
          },
        },
      },
    },
    responses: {
      200: {
        description: "Active team changed",
        content: {
          "application/json": {
            schema: z.object({
              teamNumber: z.number().int(),
              revision: z.number().int(),
            }),
          },
        },
      },
      403: { description: "Not granted to this team or account" },
      409: { description: "Stale active team context" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/users",
    tags: ["Manager - Users"],
    summary: "List users",
    responses: {
      200: {
        description: "Users",
        content: {
          "application/json": {
            schema: z.array(
              z.object({
                id: z.string(),
                email: z.string().email(),
                username: z.string().nullable(),
                role: z.string(),
              }),
            ),
          },
        },
      },
      401: { description: "Unauthorized" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "delete",
    path: "/v1/manager/user",
    tags: ["Manager - Users"],
    summary: "Delete the current user",
    responses: {
      200: { description: "Deleted" },
      401: { description: "Unauthorized" },
      403: { description: "Cannot be performed using an API key" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "post",
    path: "/v1/manager/upgradeuser",
    tags: ["Manager - Users"],
    summary: "Upgrade current user to Scouting Lead",
    responses: {
      200: { description: "Upgraded" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
      400: { description: "Invalid request" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/analysts",
    tags: ["Manager - Users"],
    summary: "List analysts",
    responses: {
      200: {
        description: "Analysts",
        content: {
          "application/json": {
            schema: z.array(
              z.object({ id: z.string(), username: z.string().nullable() }),
            ),
          },
        },
      },
      401: { description: "Unauthorized" },
      403: { description: "Not a scouting lead" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/code",
    tags: ["Manager - Teams"],
    summary: "Get team code for current user",
    responses: {
      200: {
        description: "Team code",
        content: {
          "application/json": { schema: z.object({ code: z.string() }) },
        },
      },
      401: { description: "Unauthorized" },
      403: { description: "Not authorized to get the team code" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "post",
    path: "/v1/manager/dashboard/scoutreport",
    tags: ["Manager - Scout Reports"],
    summary: "Create scout report from dashboard",
    request: {
      body: {
        content: {
          "application/json": {
            schema: z.object({
              match: z.number().int(),
              team: z.number().int(),
              notes: z.string().optional(),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: "Created",
        content: {
          "application/json": { schema: z.object({ uuid: z.string() }) },
        },
      },
      401: { description: "Unauthorized" },
      403: { description: "Cannot be performed using an API key" },
      400: { description: "Invalid request" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/team-tournament-status",
    tags: ["Manager - Tournaments"],
    summary: "Get status of current team in tournaments",
    responses: {
      200: {
        description: "Status",
        content: {
          "application/json": {
            schema: z.object({
              tournaments: z.array(
                z.object({
                  id: z.string(),
                  code: z.string(),
                  status: z.string(),
                }),
              ),
            }),
          },
        },
      },
      401: { description: "Unauthorized" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/match-results-page",
    tags: ["Manager - Matches"],
    summary: "Get match results page data",
    responses: {
      200: {
        description: "Results",
        content: {
          "application/json": {
            schema: z.object({ matches: z.array(MatchSchema) }),
          },
        },
      },
      401: { description: "Unauthorized" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "put",
    path: "/v1/manager/notes/{uuid}",
    tags: ["Manager - Notes"],
    summary: "Update scout report notes (SCOUTING_LEAD)",
    request: {
      params: z.object({ uuid: z.string() }),
      body: {
        content: {
          "application/json": { schema: z.object({ note: z.string() }) },
        },
      },
    },
    responses: {
      200: { description: "Note updated" },
      400: { description: "Invalid request" },
      401: { description: "Unauthorized" },
      403: { description: "Not authorized" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "get",
    path: "/v1/manager/scoutershift/scouters",
    tags: ["Manager - Scouters"],
    summary: "List scouters for current team",
    request: { query: z.object({ archived: z.string().optional() }) },
    responses: {
      200: {
        description: "Scouters",
        content: {
          "application/json": {
            schema: z.array(
              z.object({ uuid: z.string(), name: z.string().nullable() }),
            ),
          },
        },
      },
      401: { description: "Unauthorized" },
      403: { description: "User not affiliated with a team" },
    },
    security: [{ bearerAuth: [] }],
  });
  registry.registerPath({
    method: "post",
    path: "/v1/manager/noteam",
    tags: ["Manager - Users"],
    summary: "Set current user to ANALYST and remove team",
    responses: {
      200: {
        description: "Updated",
        content: {
          "application/json": {
            schema: z.object({
              id: z.string(),
              role: z.string(),
              teamNumber: z.number().nullable(),
            }),
          },
        },
      },
      401: { description: "Unauthorized" },
      403: { description: "Cannot be performed using an API key" },
    },
    security: [{ bearerAuth: [] }],
  });
}
