import type { OperationDefinition } from "./http.js";
import { parameter, pagination, sourceWorkspacesQuery } from "./http.js";
import { Freshness, Id, nullableTimestamp } from "../schemas/common.js";
import {
  Alliance,
  ComputedRanking,
  EventRef,
  MatchLevel,
  MatchSummary,
  OfficialRanking,
  RankingMode,
  ScheduleItem,
  TeamRef,
} from "../schemas/events.js";
import { Type } from "@sinclair/typebox";

export const eventsOperations = {
  "events.teams": {
    method: "GET",
    path: "/v2/app/events/{eventId}/teams",
    http: { conditional: true, query: pagination() },
    output: Type.Object(
      {
        event: EventRef,
        rosterRevision: Id,
        items: Type.Array(
          Type.Object(
            {
              participantId: Id,
              team: TeamRef,
              robotBuildId: Type.Union([Id, Type.Null()]),
            },
            { additionalProperties: false },
          ),
          { maxItems: 100 },
        ),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "events.home": {
    method: "GET",
    path: "/v2/app/events/{eventId}/home",
    http: { conditional: true, query: [sourceWorkspacesQuery] },
    output: Type.Object(
      {
        event: EventRef,
        selectedTeam: Type.Union([TeamRef, Type.Null()]),
        currentMatch: Type.Union([
          Type.Null(),
          Type.Object(
            {
              reason: Type.Union([
                Type.Literal("observed_live"),
                Type.Literal("next_scheduled"),
                Type.Literal("latest_result"),
              ]),
              match: MatchSummary,
            },
            { additionalProperties: false },
          ),
        ]),
        nextTeamMatch: Type.Union([MatchSummary, Type.Null()]),
        nextTeamMatchState: Type.Union([
          Type.Literal("available"),
          Type.Literal("no_team_selected"),
          Type.Literal("not_scheduled"),
          Type.Literal("all_complete"),
        ]),
        leadingTeams: Type.Array(OfficialRanking, { maxItems: 4 }),
        rankingStatus: Type.Union([
          Type.Literal("published"),
          Type.Literal("not_published"),
          Type.Literal("unavailable"),
        ]),
        freshness: Freshness,
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "events.matches": {
    method: "GET",
    path: "/v2/app/events/{eventId}/matches",
    http: {
      conditional: true,
      query: [
        parameter(
          "level",
          Type.String({
            enum: ["qualification", "playoff", "practice"],
            default: "qualification",
          }),
        ),
        parameter("teamId", Id),
        sourceWorkspacesQuery,
        ...pagination(),
      ],
    },
    output: Type.Object(
      {
        event: EventRef,
        scheduleStatus: Type.Union([
          Type.Literal("not_published"),
          Type.Literal("partial"),
          Type.Literal("published"),
        ]),
        items: Type.Array(ScheduleItem, { maxItems: 100 }),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
        filterOptions: Type.Object(
          {
            teamDirectoryEventId: Id,
            rosterRevision: Id,
            levels: Type.Array(MatchLevel),
          },
          { additionalProperties: false },
        ),
        freshness: Freshness,
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "events.rankings": {
    method: "GET",
    path: "/v2/app/events/{eventId}/rankings",
    http: {
      conditional: true,
      query: [parameter("mode", RankingMode), ...pagination()],
    },
    output: Type.Object(
      {
        event: EventRef,
        mode: RankingMode,
        status: Type.Union([
          Type.Literal("available"),
          Type.Literal("not_published"),
          Type.Literal("insufficient_data"),
          Type.Literal("unavailable"),
        ]),
        definition: Type.Object(
          {
            id: Id,
            version: Id,
            label: Type.String(),
            population: Type.String(),
            eligibleLevels: Type.Array(Type.Literal("qualification")),
            surrogatePolicy: Type.String(),
            disqualificationPolicy: Type.String(),
            scoreKind: Type.String(),
          },
          { additionalProperties: false },
        ),
        items: Type.Union([
          Type.Array(OfficialRanking, { maxItems: 100 }),
          Type.Array(ComputedRanking, { maxItems: 100 }),
        ]),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
        freshness: Freshness,
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "events.alliances": {
    method: "GET",
    path: "/v2/app/events/{eventId}/alliances",
    http: { conditional: true },
    output: Type.Object(
      {
        event: EventRef,
        selectionStatus: Type.Union([
          Type.Literal("not_scheduled"),
          Type.Literal("scheduled"),
          Type.Literal("in_progress"),
          Type.Literal("published"),
          Type.Literal("not_applicable"),
          Type.Literal("unknown"),
        ]),
        selectionScheduledAt: nullableTimestamp,
        items: Type.Array(Alliance, { maxItems: 32 }),
        nextCursor: Type.Null(),
        freshness: Freshness,
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
} as const satisfies Record<string, OperationDefinition>;
