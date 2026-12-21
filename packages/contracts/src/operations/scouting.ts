import type { OperationDefinition } from "./http.js";
import { parameter, pagination, searchQuery } from "./http.js";
import { Id, Timestamp } from "../schemas/common.js";
import { TeamRef } from "../schemas/events.js";
import {
  CoverageCount,
  CoverageSlot,
  ScoutingShift,
  ScoutingShiftPlan,
} from "../schemas/scouting.js";
import { Type } from "@sinclair/typebox";
import {
  ScoutingAllianceAction,
  ScoutingAllianceState,
} from "../schemas/scouting-alliance.js";

export const scoutingOperations = {
  "scouting.alliance.get": {
    method: "GET",
    path: "/v2/app/scouting/{eventId}/alliance",
    output: ScoutingAllianceState,
    statuses: [200],
  },
  "scouting.alliance.update": {
    method: "POST",
    path: "/v2/app/scouting/{eventId}/alliance",
    input: ScoutingAllianceAction,
    output: ScoutingAllianceState,
    statuses: [200],
  },
  "scouting.assignees": {
    method: "GET",
    path: "/v2/app/scouting/{eventId}/assignees",
    http: { conditional: true, query: [searchQuery(), ...pagination()] },
    output: Type.Object(
      {
        items: Type.Array(
          Type.Object(
            {
              scouterId: Id,
              displayName: Type.String(),
              eligible: Type.Boolean(),
              archived: Type.Boolean(),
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
  "scouting.responses": {
    method: "GET",
    path: "/v2/app/scouting/{eventId}/responses",
    http: {
      conditional: true,
      query: [
        searchQuery(),
        parameter("matchId", Id),
        parameter("teamId", Id),
        parameter("scouterId", Id),
        parameter("station", Type.String({ pattern: "^[RB][1-3]$" })),
        parameter("flaggedByMe", Type.Boolean()),
        ...pagination(),
      ],
    },
    output: Type.Object(
      {
        items: Type.Array(
          Type.Object(
            {
              reportId: Id,
              matchId: Id,
              matchLabel: Type.String(),
              participantId: Id,
              team: TeamRef,
              station: Type.Union([Type.String(), Type.Null()]),
              scouter: Type.Object(
                { scouterId: Id, displayName: Type.String() },
                { additionalProperties: false },
              ),
              receivedAt: Type.Union([Timestamp, Type.Null()]),
              capturedAt: Type.Union([Timestamp, Type.Null()]),
              captureRevision: Id,
              reportSchemaVersion: Id,
              isFlaggedByMe: Type.Boolean(),
            },
            { additionalProperties: false },
          ),
          { maxItems: 100 },
        ),
        reportRevision: Id,
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "scouting.coverage": {
    method: "GET",
    path: "/v2/app/scouting/{eventId}/coverage",
    http: {
      conditional: true,
      query: [
        parameter(
          "competitionLevel",
          Type.String({ enum: ["quals", "elims", "finals"] }),
        ),
        parameter("shiftId", Id),
        ...pagination(),
      ],
    },
    output: Type.Object(
      {
        eventId: Id,
        scheduleRevision: Id,
        shiftRevision: Id,
        reportRevision: Id,
        asOf: Timestamp,
        gracePolicyVersion: Id,
        summary: Type.Object(
          {
            eligibleTargets: CoverageCount,
            assignedTargets: CoverageCount,
            coveredTargets: CoverageCount,
            assignmentCount: CoverageCount,
            completedAssignments: CoverageCount,
            missedAssignments: CoverageCount,
            unknownAssignments: CoverageCount,
          },
          { additionalProperties: false },
        ),
        groups: Type.Array(
          Type.Object(
            {
              shiftId: Type.Union([Id, Type.Null()]),
              label: Type.String(),
              matches: Type.Array(
                Type.Object(
                  {
                    matchId: Id,
                    label: Type.String(),
                    status: Type.Union([
                      Type.Literal("scheduled"),
                      Type.Literal("in_progress"),
                      Type.Literal("completed"),
                      Type.Literal("awaiting_result"),
                      Type.Literal("cancelled"),
                    ]),
                    slots: Type.Array(CoverageSlot, {
                      minItems: 6,
                      maxItems: 6,
                    }),
                  },
                  { additionalProperties: false },
                ),
                { maxItems: 50 },
              ),
            },
            { additionalProperties: false },
          ),
          { maxItems: 50 },
        ),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "scouting.scouters": {
    method: "GET",
    path: "/v2/app/scouting/{eventId}/scouters",
    http: { conditional: true, query: [searchQuery(), ...pagination()] },
    output: Type.Object(
      {
        items: Type.Array(
          Type.Object(
            {
              scouterId: Id,
              displayName: Type.String(),
              archived: Type.Boolean(),
              reportCount: CoverageCount,
              assignedCount: CoverageCount,
              completedCount: CoverageCount,
              missedCount: Type.Union([CoverageCount, Type.Null()]),
              unknownCount: CoverageCount,
            },
            { additionalProperties: false },
          ),
          { maxItems: 100 },
        ),
        asOf: Timestamp,
        coverageRevision: Id,
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "scouting.shifts.get": {
    method: "GET",
    path: "/v2/app/scouting/{eventId}/shifts",
    http: { conditional: true },
    output: ScoutingShiftPlan,
    statuses: [200],
  },
  "scouting.shifts.preview": {
    method: "POST",
    path: "/v2/app/scouting/{eventId}/shifts/preview",
    http: { idempotency: false },
    input: Type.Object(
      {
        scheduleRevision: Id,
        baseRevision: Id,
        shifts: Type.Array(ScoutingShift, { maxItems: 100 }),
        eligibleScouterIds: Type.Optional(Type.Array(Id, { maxItems: 1000 })),
      },
      { additionalProperties: false },
    ),
    output: Type.Object(
      {
        scheduleRevision: Id,
        baseRevision: Id,
        proposedShifts: Type.Array(ScoutingShift, { maxItems: 100 }),
        unassignedCount: Type.Integer({ minimum: 0 }),
        warnings: Type.Array(Type.String()),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "scouting.shifts.replace": {
    method: "PUT",
    path: "/v2/app/scouting/{eventId}/shifts",
    http: { ifMatch: true },
    input: Type.Object(
      {
        scheduleRevision: Id,
        shifts: Type.Array(ScoutingShift, { maxItems: 100 }),
      },
      { additionalProperties: false },
    ),
    output: ScoutingShiftPlan,
    statuses: [200],
  },
} as const satisfies Record<string, OperationDefinition>;
