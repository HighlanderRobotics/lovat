import { Type, type Static, type TSchema } from "@sinclair/typebox";

export const Id = Type.String({ minLength: 1, maxLength: 128 });
export const Timestamp = Type.String({
  pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$",
});
export const Role = Type.Union([Type.Literal("admin"), Type.Literal("member")]);
export const SourceMode = Type.Union([
  Type.Literal("INCLUDE"),
  Type.Literal("EXCLUDE"),
]);
export const TeamSourceRule = Type.Object(
  {
    mode: SourceMode,
    items: Type.Array(
      Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
      { maxItems: 1000 },
    ),
  },
  { additionalProperties: false },
);
export const TournamentSourceRule = Type.Object(
  {
    mode: SourceMode,
    items: Type.Array(Type.String({ minLength: 1, maxLength: 128 }), {
      maxItems: 1000,
    }),
  },
  { additionalProperties: false },
);
export type TeamSourceRule = Static<typeof TeamSourceRule>;
export type TournamentSourceRule = Static<typeof TournamentSourceRule>;

export const Preferences = Type.Object(
  {
    season: Type.Integer({ minimum: 1992, maximum: 9999 }),
    currentEventId: Type.Union([Id, Type.Null()]),
    teamSourceRule: TeamSourceRule,
    tournamentSourceRule: TournamentSourceRule,
    revision: Id,
    updatedAt: Timestamp,
  },
  { additionalProperties: false },
);
export type Preferences = Static<typeof Preferences>;
export const PreferencePatch = Type.Partial(
  Type.Omit(Preferences, ["revision", "updatedAt"]),
  { minProperties: 1, additionalProperties: false },
);

export const Installation = Type.Object(
  {
    id: Type.String({ minLength: 16, maxLength: 128 }),
    platform: Type.Union([
      Type.Literal("ios"),
      Type.Literal("android"),
      Type.Literal("web"),
      Type.Literal("windows"),
      Type.Literal("macos"),
      Type.Literal("linux"),
    ]),
    appVersion: Type.String({ minLength: 1, maxLength: 40 }),
    label: Type.Optional(Type.String({ minLength: 1, maxLength: 80 })),
  },
  { additionalProperties: false },
);
export const SessionSummary = Type.Object(
  {
    id: Id,
    installation: Installation,
    createdAt: Timestamp,
    authenticatedAt: Timestamp,
    lastSeenAt: Timestamp,
    idleExpiresAt: Timestamp,
    absoluteExpiresAt: Timestamp,
    current: Type.Boolean(),
    status: Type.Union([
      Type.Literal("active"),
      Type.Literal("revoked"),
      Type.Literal("expired"),
    ]),
  },
  { additionalProperties: false },
);
export type SessionSummary = Static<typeof SessionSummary>;
export const AccountState = Type.Union([
  Type.Literal("profileRequired"),
  Type.Literal("ready"),
  Type.Literal("membershipRequired"),
  Type.Literal("verificationRequired"),
  Type.Literal("sourceIntroRequired"),
]);
export const TeamChoice = Type.Union([
  Type.Literal("undecided"),
  Type.Literal("skipped"),
  Type.Literal("joined"),
]);
export const Onboarding = Type.Object(
  {
    teamChoice: TeamChoice,
    pendingClaimId: Type.Union([Id, Type.Null()]),
    sourceIntroCompleted: Type.Boolean(),
  },
  { additionalProperties: false },
);
export const ChallengeInput = Type.Object(
  {
    clientId: Type.String({ minLength: 1, maxLength: 128 }),
    installationId: Type.String({ minLength: 16, maxLength: 128 }),
  },
  { additionalProperties: false },
);
export const Challenge = Type.Object(
  { challengeId: Id, nonce: Type.String(), expiresAt: Timestamp },
  { additionalProperties: false },
);
export const RegistrationInput = Type.Object(
  {
    challengeId: Id,
    idToken: Type.String({ minLength: 1, maxLength: 24576 }),
    installation: Installation,
  },
  { additionalProperties: false },
);
export const Registration = Type.Object(
  {
    session: SessionSummary,
    sessionToken: Type.Union([Type.String(), Type.Null()]),
    credentialDelivery: Type.Union([
      Type.Literal("issued"),
      Type.Literal("unavailable_on_replay"),
    ]),
    next: AccountState,
  },
  { additionalProperties: false },
);
export const Revocation = Type.Object(
  {
    localRevoked: Type.Literal(true),
    providerRevocation: Type.Union([
      Type.Literal("complete"),
      Type.Literal("pending"),
      Type.Literal("unsupported"),
    ]),
  },
  { additionalProperties: false },
);
export const Bootstrap = Type.Object(
  {
    user: Type.Object(
      {
        id: Id,
        displayName: Type.Union([Type.String(), Type.Null()]),
        displayNameConfirmed: Type.Boolean(),
        emailVerified: Type.Boolean(),
      },
      { additionalProperties: false },
    ),
    accountState: AccountState,
    onboarding: Onboarding,
    session: SessionSummary,
    workspace: Type.Union([
      Type.Object(
        {
          id: Id,
          name: Type.String(),
          teamNumber: Type.Union([Type.Integer(), Type.Null()]),
        },
        { additionalProperties: false },
      ),
      Type.Null(),
    ]),
    role: Type.Union([Role, Type.Null()]),
    capabilities: Type.Array(Type.String()),
    authorizationRevision: Id,
    preferences: Type.Union([Preferences, Type.Null()]),
    serverTime: Timestamp,
  },
  { additionalProperties: false },
);
export const Problem = Type.Object(
  {
    type: Type.String(),
    title: Type.String(),
    status: Type.Integer(),
    code: Type.String(),
    detail: Type.String(),
    requestId: Type.String(),
    fieldErrors: Type.Optional(
      Type.Array(
        Type.Object(
          { path: Type.String(), code: Type.String(), message: Type.String() },
          { additionalProperties: false },
        ),
      ),
    ),
  },
  { additionalProperties: false },
);
export type Problem = Static<typeof Problem>;
export const Envelope = <T extends TSchema>(data: T) =>
  Type.Object(
    {
      data,
      meta: Type.Object(
        {
          schemaVersion: Type.Literal(2),
          generatedAt: Timestamp,
          dataRevision: Type.Optional(
            Type.String({ minLength: 1, maxLength: 1024 }),
          ),
        },
        { additionalProperties: false },
      ),
    },
    { additionalProperties: false },
  );

const Profile = Type.Object(
  {
    userId: Id,
    displayName: Type.Union([Type.String(), Type.Null()]),
    displayNameConfirmed: Type.Boolean(),
    email: Type.Union([Type.String(), Type.Null()]),
    avatarMediaId: Type.Union([Id, Type.Null()]),
    membershipSummary: Type.Union([
      Type.Object(
        {
          workspaceId: Id,
          name: Type.String(),
          teamNumber: Type.Integer(),
          role: Role,
        },
        { additionalProperties: false },
      ),
      Type.Null(),
    ]),
    capabilities: Type.Array(Type.String()),
    revision: Id,
    updatedAt: Timestamp,
  },
  { additionalProperties: false },
);
export const OnboardingTeam = Type.Object(
  {
    teamId: Id,
    teamNumber: Type.Integer({ minimum: 1 }),
    name: Type.String(),
    registrationState: Type.Union([
      Type.Literal("unregistered"),
      Type.Literal("registered"),
      Type.Literal("pendingOwn"),
      Type.Literal("pendingOther"),
    ]),
  },
  { additionalProperties: false },
);
const optionFields = {
  label: Type.String(),
  secondaryLabel: Type.Optional(Type.String()),
  selected: Type.Boolean(),
  available: Type.Boolean(),
};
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
export const Member = Type.Object(
  {
    membershipId: Id,
    userId: Id,
    displayName: Type.String(),
    workspaceDisplayNameOverride: Type.Union([Type.String(), Type.Null()]),
    role: Role,
    joinedAt: Timestamp,
    capabilities: Type.Array(Type.String()),
    revision: Id,
    updatedAt: Timestamp,
  },
  { additionalProperties: false },
);
export const ReportFlag = Type.Object(
  {
    reportId: Id,
    isFlagged: Type.Boolean(),
    revision: Id,
  },
  { additionalProperties: false },
);
export const ReportNotes = Type.Object(
  {
    reportId: Id,
    text: Type.String(),
    revision: Id,
    originalSubmittedAt: Timestamp,
    correctedAt: Type.Union([Timestamp, Type.Null()]),
    correctedBy: Type.Union([
      Type.Object(
        { displayName: Type.String() },
        { additionalProperties: false },
      ),
      Type.Null(),
    ]),
    canEdit: Type.Boolean(),
  },
  { additionalProperties: false },
);
const ShiftStations = Type.Object(
  {
    R1: Type.Array(Id, { maxItems: 8 }),
    R2: Type.Array(Id, { maxItems: 8 }),
    R3: Type.Array(Id, { maxItems: 8 }),
    B1: Type.Array(Id, { maxItems: 8 }),
    B2: Type.Array(Id, { maxItems: 8 }),
    B3: Type.Array(Id, { maxItems: 8 }),
  },
  { additionalProperties: false },
);
export const ScoutingShift = Type.Object(
  {
    shiftId: Id,
    label: Type.Optional(Type.String({ maxLength: 160 })),
    competitionLevel: Type.Union([
      Type.Literal("quals"),
      Type.Literal("elims"),
      Type.Literal("finals"),
    ]),
    fromMatchId: Id,
    toMatchId: Id,
    slots: ShiftStations,
  },
  { additionalProperties: false },
);
const ScoutingShiftPlan = Type.Object(
  {
    eventId: Id,
    scheduleRevision: Id,
    revision: Id,
    items: Type.Array(ScoutingShift, { maxItems: 100 }),
    nextCursor: Type.Null(),
  },
  { additionalProperties: false },
);
export const TimelineItem = Type.Object(
  {
    reportEventId: Id,
    sequence: Type.Integer({ minimum: 0 }),
    eventType: Type.String(),
    elapsedMs: Type.Union([Type.Number(), Type.Null()]),
    phaseId: Type.Union([Id, Type.Null()]),
    label: Type.String(),
    rendering: Type.Union([Type.Literal("known"), Type.Literal("unknown")]),
    anomalies: Type.Array(
      Type.Union([
        Type.Literal("clock_before_start"),
        Type.Literal("clock_out_of_order"),
        Type.Literal("missing_time"),
        Type.Literal("unknown_type"),
      ]),
    ),
  },
  { additionalProperties: false },
);
const nullableId = Type.Union([Id, Type.Null()]);
const nullableTimestamp = Type.Union([Timestamp, Type.Null()]);
const ParticipantRef = Type.Object(
  {
    participantId: Id,
    team: TeamRef,
    robotBuildId: nullableId,
    surrogate: Type.Boolean(),
    disqualified: Type.Boolean(),
  },
  { additionalProperties: false },
);
const AssignmentState = Type.Union([
  Type.Literal("pending"),
  Type.Literal("complete"),
  Type.Literal("missed"),
  Type.Literal("unknown"),
  Type.Literal("locked"),
]);
const CoverageSlot = Type.Object(
  {
    station: Type.String(),
    participant: Type.Union([ParticipantRef, Type.Null()]),
    assignments: Type.Array(
      Type.Object(
        {
          scouterId: Id,
          displayName: Type.String(),
          state: AssignmentState,
        },
        { additionalProperties: false },
      ),
    ),
    reportCount: Type.Integer({ minimum: 0 }),
    coveredByAny: Type.Boolean(),
    completedAssignmentCount: Type.Integer({ minimum: 0 }),
    state: Type.Union([
      Type.Literal("unassigned"),
      Type.Literal("pending"),
      Type.Literal("partial"),
      Type.Literal("complete"),
      Type.Literal("missed"),
      Type.Literal("unknown"),
    ]),
  },
  { additionalProperties: false },
);
const ReportAttribution = Type.Object(
  {
    sourceWorkspace: Type.Object(
      {
        workspaceId: Id,
        displayName: Type.String(),
        teamNumber: Type.Union([Type.Integer(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    scouter: Type.Object(
      {
        displayName: Type.String(),
        attributionKind: Type.Union([
          Type.Literal("named"),
          Type.Literal("shared_alias"),
          Type.Literal("unknown"),
        ]),
      },
      { additionalProperties: false },
    ),
    observedAt: nullableTimestamp,
    submittedAt: Timestamp,
  },
  { additionalProperties: false },
);
const MatchLevel = Type.Union([
  Type.Literal("practice"),
  Type.Literal("qualification"),
  Type.Literal("playoff"),
]);
const MatchAlliance = Type.Object(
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
const ScheduleItem = Type.Union([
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
const CoverageCount = Type.Integer({ minimum: 0 });
const Freshness = Type.Object(
  {
    updatedAt: nullableTimestamp,
    state: Type.Union([
      Type.Literal("current"),
      Type.Literal("stale"),
      Type.Literal("pending"),
      Type.Literal("unavailable"),
    ]),
  },
  { additionalProperties: false },
);
const RankingMode = Type.Union([
  Type.Literal("official"),
  Type.Literal("average_score"),
  Type.Literal("record"),
]);
const RankingRecord = Type.Object(
  {
    wins: Type.Integer({ minimum: 0 }),
    losses: Type.Integer({ minimum: 0 }),
    ties: Type.Integer({ minimum: 0 }),
  },
  { additionalProperties: false },
);
const RankingIdentity = { participantId: Id, team: TeamRef };
const nullableNumber = Type.Union([Type.Number(), Type.Null()]);
const OfficialRanking = Type.Object(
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
const ComputedRanking = Type.Object(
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
export const FavoriteState = Type.Object(
  {
    teamId: Id,
    isFavorite: Type.Boolean(),
    revision: Id,
  },
  { additionalProperties: false },
);
export const FavoriteInput = Type.Object(
  { isFavorite: Type.Boolean() },
  { additionalProperties: false },
);
const Alliance = Type.Object(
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
const positiveCount = Type.Integer({ minimum: 0 });
const Workspace = Type.Object(
  {
    workspaceId: Id,
    teamId: Id,
    teamNumber: Type.Integer({ minimum: 1 }),
    verifiedContactEmail: Type.Union([Type.String(), Type.Null()]),
    season: Type.Integer(),
    stats: Type.Object(
      {
        reportsSubmitted: positiveCount,
        matchesScouted: positiveCount,
        eventsScouted: positiveCount,
        asOf: Timestamp,
      },
      { additionalProperties: false },
    ),
    memberCount: positiveCount,
    capabilities: Type.Array(Type.String()),
    revision: Id,
  },
  { additionalProperties: false },
);
const preferenceOptions = Type.Union([
  Type.Object(
    {
      kind: Type.Literal("current_events"),
      items: Type.Array(
        Type.Object(
          {
            ...optionFields,
            eventId: Id,
          },
          { additionalProperties: false },
        ),
        { maxItems: 50 },
      ),
      nextCursor: Type.Union([Type.String(), Type.Null()]),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      kind: Type.Literal("source_teams"),
      items: Type.Array(
        Type.Object(
          {
            ...optionFields,
            teamNumber: Type.Integer({ minimum: 1 }),
            sourceWorkspaceId: Id,
          },
          { additionalProperties: false },
        ),
        { maxItems: 50 },
      ),
      nextCursor: Type.Union([Type.String(), Type.Null()]),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      kind: Type.Literal("source_tournaments"),
      items: Type.Array(
        Type.Object(
          {
            ...optionFields,
            tournamentKey: Id,
            eventId: Id,
          },
          { additionalProperties: false },
        ),
        { maxItems: 50 },
      ),
      nextCursor: Type.Union([Type.String(), Type.Null()]),
    },
    { additionalProperties: false },
  ),
]);

// The runtime router, generated client and OpenAPI all consume these definitions.
export const operations = {
  "auth.createChallenge": {
    method: "POST",
    path: "/v2/app/auth/challenges",
    input: ChallengeInput,
    output: Challenge,
    statuses: [201],
  },
  "auth.registerSession": {
    method: "POST",
    path: "/v2/app/auth/sessions",
    input: RegistrationInput,
    output: Registration,
    statuses: [200, 201],
  },
  "auth.getBootstrap": {
    method: "GET",
    path: "/v2/app/auth/bootstrap",
    output: Bootstrap,
    statuses: [200],
  },
  "auth.listSessions": {
    method: "GET",
    path: "/v2/app/auth/sessions",
    output: Type.Object(
      {
        items: Type.Array(SessionSummary, { maxItems: 50 }),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "auth.revokeSession": {
    method: "DELETE",
    path: "/v2/app/auth/sessions/{sessionId}",
    output: Revocation,
    statuses: [200],
  },
  "auth.revokeOtherSessions": {
    method: "POST",
    path: "/v2/app/auth/sessions/revoke-others",
    input: Type.Object({}, { additionalProperties: false }),
    output: Type.Object(
      {
        revokedCount: Type.Integer({ minimum: 0 }),
        providerRevocation: Type.Literal("unsupported"),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "auth.logout": {
    method: "POST",
    path: "/v2/app/auth/logout",
    input: Type.Object(
      { providerLogout: Type.Optional(Type.Boolean()) },
      { additionalProperties: false },
    ),
    output: Revocation,
    statuses: [200],
  },
  "preferences.get": {
    method: "GET",
    path: "/v2/app/preferences",
    output: Preferences,
    statuses: [200],
  },
  "preferences.update": {
    method: "PATCH",
    path: "/v2/app/preferences",
    input: PreferencePatch,
    output: Preferences,
    statuses: [200],
  },
  "preferences.options": {
    method: "GET",
    path: "/v2/app/preferences/options",
    output: preferenceOptions,
    statuses: [200],
  },
  "profile.get": {
    method: "GET",
    path: "/v2/app/me",
    output: Profile,
    statuses: [200],
  },
  "profile.update": {
    method: "PATCH",
    path: "/v2/app/me",
    input: Type.Object(
      { displayName: Type.String({ maxLength: 512 }) },
      { additionalProperties: false },
    ),
    output: Profile,
    statuses: [200],
  },
  "onboarding.requestCode": {
    method: "POST",
    path: "/v2/app/onboarding/code-requests",
    input: Type.Object({ teamId: Id }, { additionalProperties: false }),
    output: Type.Object(
      { status: Type.Literal("accepted") },
      { additionalProperties: false },
    ),
    statuses: [202],
  },
  "onboarding.skipTeam": {
    method: "POST",
    path: "/v2/app/onboarding/skip-team",
    input: Type.Object({}, { additionalProperties: false }),
    output: Type.Object(
      {
        next: Type.Literal("ready"),
        workspace: Type.Null(),
        role: Type.Null(),
        pendingClaimId: Type.Union([Id, Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "onboarding.teams.search": {
    method: "GET",
    path: "/v2/app/onboarding/teams",
    output: Type.Object(
      {
        items: Type.Array(OnboardingTeam, { maxItems: 50 }),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "onboarding.join": {
    method: "POST",
    path: "/v2/app/onboarding/join",
    input: Type.Object(
      {
        teamId: Id,
        code: Type.String({ minLength: 1, maxLength: 128 }),
      },
      { additionalProperties: false },
    ),
    output: Type.Object(
      {
        workspaceId: Id,
        membershipId: Id,
        role: Role,
        next: Type.Union([
          Type.Literal("sourceIntroRequired"),
          Type.Literal("ready"),
        ]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "onboarding.complete": {
    method: "POST",
    path: "/v2/app/onboarding/complete",
    input: Type.Object({}, { additionalProperties: false }),
    output: Type.Object(
      { next: Type.Literal("ready") },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "events.teams": {
    method: "GET",
    path: "/v2/app/events/{eventId}/teams",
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
  "team.favorite.get": {
    method: "GET",
    path: "/v2/app/team/{teamId}/favorite",
    output: FavoriteState,
    statuses: [200],
  },
  "team.favorite.set": {
    method: "PUT",
    path: "/v2/app/team/{teamId}/favorite",
    input: FavoriteInput,
    output: FavoriteState,
    statuses: [200],
  },
  "members.list": {
    method: "GET",
    path: "/v2/app/members",
    output: Type.Object(
      {
        items: Type.Array(Member, { maxItems: 100 }),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "members.get": {
    method: "GET",
    path: "/v2/app/members/{membershipId}",
    output: Member,
    statuses: [200],
  },
  "members.update": {
    method: "PATCH",
    path: "/v2/app/members/{membershipId}",
    input: Type.Object(
      {
        workspaceDisplayNameOverride: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    output: Member,
    statuses: [200],
  },
  "contact.create": {
    method: "POST",
    path: "/v2/app/contact",
    input: Type.Object(
      { subject: Type.String(), message: Type.String() },
      { additionalProperties: false },
    ),
    output: Type.Object(
      { contactId: Id, status: Type.Literal("accepted") },
      { additionalProperties: false },
    ),
    statuses: [202],
  },
  "reports.flag.get": {
    method: "GET",
    path: "/v2/app/reports/{reportId}/flag",
    output: ReportFlag,
    statuses: [200],
  },
  "reports.flag.set": {
    method: "PUT",
    path: "/v2/app/reports/{reportId}/flag",
    input: Type.Object(
      { isFlagged: Type.Boolean() },
      { additionalProperties: false },
    ),
    output: ReportFlag,
    statuses: [200],
  },
  "reports.notes.get": {
    method: "GET",
    path: "/v2/app/reports/{reportId}/notes",
    output: ReportNotes,
    statuses: [200],
  },
  "reports.notes.update": {
    method: "PATCH",
    path: "/v2/app/reports/{reportId}/notes",
    input: Type.Object(
      { text: Type.String() },
      { additionalProperties: false },
    ),
    output: ReportNotes,
    statuses: [200],
  },
  "reports.timeline": {
    method: "GET",
    path: "/v2/app/reports/{reportId}/timeline",
    output: Type.Object(
      {
        reportId: Id,
        captureRevision: Id,
        seasonDefinitionVersion: Id,
        timingStatus: Type.Union([
          Type.Literal("available"),
          Type.Literal("partial"),
          Type.Literal("unavailable"),
        ]),
        items: Type.Array(TimelineItem, { maxItems: 100 }),
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    statuses: [200],
  },
  "scouting.assignees": {
    method: "GET",
    path: "/v2/app/scouting/{eventId}/assignees",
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
    output: ScoutingShiftPlan,
    statuses: [200],
  },
  "scouting.shifts.preview": {
    method: "POST",
    path: "/v2/app/scouting/{eventId}/shifts/preview",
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
  "workspace.get": {
    method: "GET",
    path: "/v2/app/workspace",
    output: Workspace,
    statuses: [200],
  },
} as const;
export type OperationId = keyof typeof operations;
export type OperationOutput<K extends OperationId> = Static<
  (typeof operations)[K]["output"]
>;
export type OperationInput<K extends OperationId> =
  (typeof operations)[K] extends { input: infer T extends TSchema }
    ? Static<T>
    : never;
