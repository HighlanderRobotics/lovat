import {
  Id,
  nullableId,
  nullableNumber,
  nullableTimestamp,
  Timestamp,
} from "./common.js";
import { ReportAttribution } from "./reports.js";
import { Type } from "@sinclair/typebox";

export const TeamRef = Type.Object(
  {
    teamId: Id,
    teamNumber: Type.Integer({ minimum: 1 }),
    name: Type.String(),
    mediaId: Type.Union([Id, Type.Null()]),
  },
  { additionalProperties: false },
);

export const EventRef = Type.Object(
  {
    eventId: Id,
    name: Type.String(),
    season: Type.Integer(),
    timeZone: Type.String(),
    startsOn: Type.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" }),
    endsOn: Type.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" }),
  },
  { additionalProperties: false },
);

export const ParticipantRef = Type.Object(
  {
    participantId: Id,
    team: TeamRef,
    robotBuildId: nullableId,
    surrogate: Type.Boolean(),
    disqualified: Type.Boolean(),
  },
  { additionalProperties: false },
);

export const MatchLevel = Type.Union([
  Type.Literal("practice"),
  Type.Literal("qualification"),
  Type.Literal("playoff"),
]);

export const MatchAlliance = Type.Object(
  {
    stations: Type.Array(
      Type.Object(
        {
          station: Type.Integer({ minimum: 1 }),
          participant: Type.Union([ParticipantRef, Type.Null()]),
          coverage: Type.Object(
            {
              ownReportCount: Type.Integer({ minimum: 0 }),
              sharedReportCount: Type.Integer({ minimum: 0 }),
              displayReport: Type.Union([
                Type.Null(),
                Type.Object(
                  {
                    reportId: Id,
                    attribution: ReportAttribution,
                  },
                  { additionalProperties: false },
                ),
              ]),
            },
            { additionalProperties: false },
          ),
        },
        { additionalProperties: false },
      ),
      { minItems: 3, maxItems: 3 },
    ),
    result: Type.Object(
      {
        score: Type.Union([Type.Number(), Type.Null()]),
        rankingPoints: Type.Union([
          Type.Null(),
          Type.Object(
            {
              total: Type.Union([Type.Number(), Type.Null()]),
              components: Type.Array(
                Type.Object(
                  {
                    id: Id,
                    label: Type.String(),
                    points: Type.Union([Type.Number(), Type.Null()]),
                    achieved: Type.Union([Type.Boolean(), Type.Null()]),
                  },
                  { additionalProperties: false },
                ),
              ),
              definitionVersion: Id,
            },
            { additionalProperties: false },
          ),
        ]),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

export const MatchSummary = Type.Object(
  {
    matchId: Id,
    eventId: Id,
    label: Type.String(),
    displayOrder: Type.Integer({ minimum: 0 }),
    level: MatchLevel,
    setNumber: Type.Union([Type.Integer(), Type.Null()]),
    matchNumber: Type.Integer(),
    status: Type.Union([
      Type.Literal("scheduled"),
      Type.Literal("in_progress"),
      Type.Literal("awaiting_result"),
      Type.Literal("completed"),
      Type.Literal("cancelled"),
    ]),
    scheduledAt: nullableTimestamp,
    predictedStartAt: nullableTimestamp,
    actualStartAt: nullableTimestamp,
    alliances: Type.Object(
      { red: MatchAlliance, blue: MatchAlliance },
      { additionalProperties: false },
    ),
    resultStatus: Type.Union([
      Type.Literal("unpublished"),
      Type.Literal("provisional"),
      Type.Literal("final"),
      Type.Literal("corrected"),
    ]),
    winningAlliance: Type.Union([
      Type.Literal("red"),
      Type.Literal("blue"),
      Type.Literal("tie"),
      Type.Null(),
    ]),
    prediction: Type.Union([
      Type.Null(),
      Type.Object(
        {
          redScore: Type.Union([Type.Number(), Type.Null()]),
          blueScore: Type.Union([Type.Number(), Type.Null()]),
          modelVersion: Id,
          computedAt: Timestamp,
          inputRevision: Id,
        },
        { additionalProperties: false },
      ),
    ]),
    coverage: Type.Object(
      {
        ownReportCount: Type.Integer({ minimum: 0 }),
        sharedReportCount: Type.Integer({ minimum: 0 }),
        coveredParticipantCount: Type.Integer({ minimum: 0 }),
        expectedParticipantCount: Type.Integer({ minimum: 0 }),
        state: Type.Union([
          Type.Literal("none"),
          Type.Literal("partial"),
          Type.Literal("complete"),
        ]),
      },
      { additionalProperties: false },
    ),
    revision: Id,
  },
  { additionalProperties: false },
);

export const ScheduleItem = Type.Union([
  Type.Object(
    { kind: Type.Literal("match"), match: MatchSummary },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      kind: Type.Literal("gap"),
      id: Id,
      displayOrder: Type.Integer({ minimum: 0 }),
      label: Type.String(),
      startsAt: nullableTimestamp,
      endsAt: nullableTimestamp,
      afterMatchId: nullableId,
      beforeMatchId: nullableId,
      evidence: Type.Union([
        Type.Literal("official"),
        Type.Literal("inferred"),
      ]),
    },
    { additionalProperties: false },
  ),
]);

export const RankingMode = Type.Union([
  Type.Literal("official"),
  Type.Literal("average_score"),
  Type.Literal("record"),
]);

export const RankingRecord = Type.Object(
  {
    wins: Type.Integer({ minimum: 0 }),
    losses: Type.Integer({ minimum: 0 }),
    ties: Type.Integer({ minimum: 0 }),
  },
  { additionalProperties: false },
);

export const RankingIdentity = { participantId: Id, team: TeamRef };

export const OfficialRanking = Type.Object(
  {
    ...RankingIdentity,
    rank: Type.Integer({ minimum: 1 }),
    qualificationMatchesPlayed: Type.Integer({ minimum: 0 }),
    rankingPoints: nullableNumber,
    record: Type.Union([RankingRecord, Type.Null()]),
    criteria: Type.Array(
      Type.Object(
        {
          id: Id,
          label: Type.String(),
          value: nullableNumber,
          unit: Type.Union([Type.String(), Type.Null()]),
        },
        { additionalProperties: false },
      ),
    ),
  },
  { additionalProperties: false },
);

export const ComputedRanking = Type.Object(
  {
    ...RankingIdentity,
    rank: Type.Union([Type.Integer({ minimum: 1 }), Type.Null()]),
    value: nullableNumber,
    unit: Type.Union([Type.Literal("points"), Type.Literal("win_fraction")]),
    record: RankingRecord,
    includedMatches: Type.Integer({ minimum: 0 }),
    excludedMatches: Type.Integer({ minimum: 0 }),
  },
  { additionalProperties: false },
);

export const Alliance = Type.Object(
  {
    allianceId: Id,
    number: Type.Integer({ minimum: 1 }),
    name: Type.Union([Type.String(), Type.Null()]),
    members: Type.Array(
      Type.Object(
        {
          slot: Type.Integer({ minimum: 1 }),
          role: Type.Union([
            Type.Literal("captain"),
            Type.Literal("pick"),
            Type.Literal("backup"),
          ]),
          pickOrder: Type.Union([Type.Integer({ minimum: 1 }), Type.Null()]),
          participant: Type.Union([ParticipantRef, Type.Null()]),
          active: Type.Boolean(),
        },
        { additionalProperties: false },
      ),
      { maxItems: 9 },
    ),
    playoffStatus: Type.Union([
      Type.Literal("unknown"),
      Type.Literal("not_started"),
      Type.Literal("active"),
      Type.Literal("eliminated"),
      Type.Literal("finalist"),
      Type.Literal("winner"),
    ]),
    nextMatchId: nullableId,
    eliminationMatchId: nullableId,
    statusLabel: Type.Union([Type.String(), Type.Null()]),
  },
  { additionalProperties: false },
);
