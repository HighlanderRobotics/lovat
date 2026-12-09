# Events API

Base: `https://api.lovat.app/v2/app`. These are proposed application contracts, not existing deployed routes. Consumers are the [Home and event pages](../pages/home-and-events.md). All operations inherit [API conventions](conventions.md), including authentication, source authorization, exact success envelopes, problem responses, pagination, and conditional requests.

## Shared schema and semantics

IDs are opaque strings. Timestamps below are UTC RFC 3339; an event's IANA time zone determines presentation. A field marked nullable is present with `null`, not omitted. Optional request fields are omitted when unused. Arrays are ordered as documented. Counts are non-negative integers; numeric metric values are finite. All examples are synthetic and do not establish season rules.

```ts
type TeamRef = { teamId: string; teamNumber: number; name: string; mediaId: string | null };
type EventRef = {
  eventId: string; name: string; season: number; timeZone: string;
  startsOn: string; endsOn: string; // local YYYY-MM-DD, inclusive
};
type ParticipantRef = {
  participantId: string; team: TeamRef; robotBuildId: string | null;
  surrogate: boolean; disqualified: boolean;
};
type Freshness = {
  updatedAt: string | null;
  state: "current" | "stale" | "pending" | "unavailable";
};
type ReportCoverage = {
  ownReportCount: number; sharedReportCount: number;
  coveredParticipantCount: number; expectedParticipantCount: number;
  state: "none" | "partial" | "complete";
};
type StationReportCoverage = {
  ownReportCount: number; sharedReportCount: number;
  displayReport: null | {reportId:string;attribution:ReportAttribution};
};
type AllianceResult = {
  score: number | null;
  rankingPoints: null | {
    total: number | null;
    components: { id: string; label: string; points: number | null; achieved: boolean | null }[];
    definitionVersion: string;
  };
};
type MatchSummary = {
  matchId: string; eventId: string; label: string; displayOrder: number;
  level: "practice" | "qualification" | "playoff";
  setNumber: number | null; matchNumber: number;
  status: "scheduled" | "in_progress" | "awaiting_result" | "completed" | "cancelled";
  scheduledAt: string | null; predictedStartAt: string | null; actualStartAt: string | null;
  alliances: {
    red: { stations: { station: number; participant: ParticipantRef | null; coverage:StationReportCoverage }[]; result: AllianceResult };
    blue: { stations: { station: number; participant: ParticipantRef | null; coverage:StationReportCoverage }[]; result: AllianceResult };
  };
  resultStatus: "unpublished" | "provisional" | "final" | "corrected";
  winningAlliance: "red" | "blue" | "tie" | null;
  prediction: null | {
    redScore: number | null; blueScore: number | null;
    modelVersion: string; computedAt: string; inputRevision: string;
  };
  coverage: ReportCoverage;
  revision: string;
};
```

`rankingPoints=null` means the format does not support that field, including ordinary playoff matches. In a supported qualification format, a present object with `total=null` means the award is unknown. Never derive unknown RP from an assumed future season rule. Actual scores and prediction scores are separate fields. `winningAlliance=null` does not imply a tie. Scouting coverage is independent of official completion and counts only reports visible under the effective source scope. Training data is excluded from competition projections unless an already supported training context explicitly selects it.

Match cards display permitted per-participant report attribution supplied by `StationReportCoverage`, using the same `ReportAttribution` shape as [Reports API](matches-and-reports.md). `displayReport` selects the latest visible own-workspace submitted report by submission time/report ID; the count and expanded list preserve every report. No inaccessible source names or author accounts may be included. A future assignment is not a submitted report and must not populate this field merely to reproduce sample names in Figma. Do not load an entire raw report to fill a card. Coverage with no known expected participants is `none`, never a misleading 0/0 complete state.

For these endpoints, require the authenticated member/admin's event-read permission and validate effective source grants before querying private report coverage. Public event facts do not permit private coverage to leak. Where supported, query `sourceWorkspaceIds` is optional, repeated, at most 50 unique IDs; omission resolves validated `teamSourceRule` preferences without changing their INCLUDE/EXCLUDE mode. Fixed event context bounds eligible observations under the saved tournament rule; an explicitly excluded event or empty INCLUDE rule yields no selected scouting coverage, while official schedule/results remain available. Never force-add the caller’s own source team as the [legacy match loader](../architecture/legacy-compatibility.md#verified-existing-code) does. Explicit source arrays override that named axis within authorized grants; malformed stored rules fail with `503 source_preferences_unavailable`. Unknown/foreign event resources return `404 resource_not_found`; explicitly unauthorized sources return `403 source_scope_denied`. Common `401`, `429`, `503`, and `504` handling applies.

All reads return `200` with `meta.schemaVersion=2`, stable materialization `generatedAt`, and `dataRevision`; `X-Request-Id` is a header only. They support authorized `304` responses, `ETag`, and `Cache-Control: private, no-cache`. Cache identity includes viewer where the projection is personalized, active workspace, visibility revision, event revision, filters, and projection version. No event list is a public CDN object merely because official match results are public.

## Home projection

### events.home

- Method/path: `GET /v2/app/events/{eventId}/home`.
- Consumer: initial Home load and pull to refresh.
- Request: `eventId`; optional `sourceWorkspaceIds`. The selected competition team comes from the active workspace’s verified competition-team association, also represented in bootstrap/workspace context, not a source rule or a body workspace ID. If that association is absent, return no own-team summary and preserve the available public event view. No cursor, arbitrary search, or supplied ranking formula.
- Success: `200`, `data: EventHome` below. No side effects. The Home projection contains a bounded number of cards rather than duplicating the full schedule.
- Errors: `404 resource_not_found`, `403 source_scope_denied`; dependency failure with usable last projection returns that projection with stale status. Only unavailable required state produces `503`.
- Cache: dependent on event schedule/results, official rankings, authorized report visibility, selected-team preference, and workspace membership. Revalidate preferences before choosing a cached personalized response.

```ts
type EventHome = {
  event: EventRef;
  selectedTeam: TeamRef | null;
  currentMatch: null | { reason: "observed_live" | "next_scheduled" | "latest_result"; match: MatchSummary };
  nextTeamMatch: MatchSummary | null;
  nextTeamMatchState: "available" | "no_team_selected" | "not_scheduled" | "all_complete";
  leadingTeams: OfficialRankingRow[]; // at most 4, matching the designed section
  rankingStatus: "published" | "not_published" | "unavailable";
  freshness: Freshness;
};
```

`observed_live` requires imported evidence of a live match; crossing a predicted start time alone does not establish it. `nextTeamMatch` uses the selected team's earliest eligible unplayed match in official display order. Cancelled matches are excluded. A next match can exist even while rankings remain unpublished. `leadingTeams` uses official rows, not derived average-score order.

Acceptance: `HOME-01`–`HOME-03`; two selected teams produce distinct personalized validators; authorized `304` checks still run after source revocation. Test no selected team, no schedule, no future match, stale import, and event switching during a request.

## Event team roster

### events.teams

- Method/path: `GET /v2/app/events/{eventId}/teams`.
- Consumer: local Home search suggestions and the Schedule team filter. This is the complete event participant directory, distinct from Home's four leading rows.
- Request: event ID, cursor/limit (default 50, maximum 100). No query text is sent; number/name matching runs against the locally cached roster. The route returns public competition identities within the authorized event, not workspace members or source-team grants.
- Success: `data:{event,rosterRevision,items,nextCursor}`. Each item is `{participantId,team:TeamRef,robotBuildId:string|null}`. Roster revision is stable across pagination. Empty unpublished rosters return an empty list, not an invented placeholder team.
- Errors: event not found, malformed cursor, and expired snapshot. A partial client download is not a server declaration that other teams do not exist.
- Consistency/cache: order by team number then participant ID; invalidate on roster, identity, build mapping, or media-reference changes. The client stages pages until a full revision is available, then atomically swaps its local roster. Existing complete cached revisions remain usable during refresh.
- Acceptance: `HOME-03`, more than 100 participants, duplicate team names, partial offline download, roster revision changing mid-download, and local results outside Home's top four.

For the single-team filter, distinct builds belonging to the same stable team can share one displayed team option while the underlying participant mappings remain preserved. No arbitrary global team-search route or new search results page is implied.

## Event match list

### events.matches

- Method/path: `GET /v2/app/events/{eventId}/matches`.
- Consumer: Match Schedule and its designed filters.
- Request: `eventId`; optional `teamId`; `level=qualification|playoff|practice` (default qualification); optional `sourceWorkspaceIds`, `cursor`, `limit=1..100` (default 50). One team filter is initially sufficient for the designed selected-team variant. A future multi-team filter must define OR/AND semantics before extending this contract.
- Success: `200`, `data: {event, scheduleStatus, items, nextCursor, filterOptions, freshness}`. `scheduleStatus` is `not_published|partial|published`; `items` is a list of `ScheduleItem` below. `filterOptions` contains `teamDirectoryEventId`, `rosterRevision`, and supported `levels`; use `events.teams` for the complete reusable team directory instead of duplicating it on every schedule page.
- Errors: `400 invalid_query` or `invalid_cursor`; `422 team_not_at_event` for a known selected team outside this event; `409 cursor_expired`; shared permission errors.
- Consistency: stable keyset order `(displayOrder, itemType, id)` within a retained snapshot. Pagination cursor binds source visibility and all filters; current permission is rechecked on every page. Changing filters requires a fresh cursor.
- Cache: invalidate after schedule, result, report-coverage, participant, or gap projection changes. Do not include a continuously changing “minutes from now” field in bytes; clients derive that label from timestamps without claiming imported live state.

```ts
type ScheduleItem =
  | { kind: "match"; match: MatchSummary }
  | { kind: "gap"; id: string; displayOrder: number;
      label: string; startsAt: string | null; endsAt: string | null;
      afterMatchId: string | null; beforeMatchId: string | null;
      evidence: "official" | "inferred" };
```

Return gaps only in the unfiltered full event schedule. A gap is context, not a competition match, and does not count as report completion. The designed “Break For Lunch” or “Alliance Selection” label is used only when supported by imported evidence; a generic inferred interval must not acquire a guessed reason. An unpublished schedule returns `200` with empty items and `not_published`; published filters with no rows return `200` with empty items and the actual schedule state.

Example of a successful no-result filtered page:

```json
{
  "data": {
    "event": {"eventId":"ev_demo","name":"Sample Regional","season":2027,"timeZone":"America/Los_Angeles","startsOn":"2027-03-01","endsOn":"2027-03-03"},
    "scheduleStatus":"published","items":[],"nextCursor":null,
    "filterOptions":{"teamDirectoryEventId":"ev_demo","rosterRevision":"roster_demo","levels":["qualification","playoff"]},
    "freshness":{"updatedAt":"2027-03-01T18:00:00Z","state":"current"}
  },
  "meta":{"schemaVersion":2,"generatedAt":"2027-03-01T18:00:00Z","dataRevision":"rev_demo"}
}
```

The reusable event roster is independent of the current match filter. Acceptance: `SCHEDULE-01`, `SCHEDULE-02`, `EVENT-ACCESS-01`, cursor tampering, snapshot expiry, missing result, surrogate/DQ, station placeholders, and report source removal.

## Rankings

### events.rankings

- Method/path: `GET /v2/app/events/{eventId}/rankings`.
- Consumer: Rankings mode selection and pagination.
- Request: `mode=official|average_score|record` (default official), plus `cursor`, `limit`. `sourceWorkspaceIds` is not needed for official-only facts and must not change those facts; any future private ranking mode requires its own explicit metric/scope contract.
- Success: `200`, `data: {event, mode, status, definition, items, nextCursor, freshness}`. `status=available|not_published|insufficient_data|unavailable`. `definition` contains `id`, `version`, `label`, `population`, `eligibleLevels`, `surrogatePolicy`, `disqualificationPolicy`, and `scoreKind`.
- Errors: invalid mode/cursor; unavailable resource; expired snapshot. No result data is represented by a successful empty list and explicit status.
- Cache: official ranking, match result, and participant revisions; computed modes additionally include definition version. No on-demand scan of all scouting events.

```ts
type OfficialRankingRow = {
  participantId: string; team: TeamRef; rank: number;
  qualificationMatchesPlayed: number; rankingPoints: number | null;
  record: { wins: number; losses: number; ties: number } | null;
  criteria: { id: string; label: string; value: number | null; unit: string | null }[];
};
type DerivedRankingRow = {
  participantId: string; team: TeamRef; rank: number | null;
  value: number | null; unit: "points" | "win_fraction";
  record: { wins: number; losses: number; ties: number };
  includedMatches: number; excludedMatches: number;
};
```

`items` is `OfficialRankingRow[]` for official mode and `DerivedRankingRow[]` otherwise. Official rank comes from the imported official payload. Derived average-score mode uses official alliance scores over eligible qualification matches; record mode orders by `(wins + 0.5 * ties) / played`, with the record displayed alongside it. In the first approved definition, qualification surrogate appearances are excluded from the team's ranking-derived record, and DQ follows official team-result semantics. If those semantics cannot be reconstructed reliably, mark derived values unavailable rather than guessing. Preserve this policy in the definition and verify it against official fixtures.

Derived equal values receive competition rank (1, 2, 2, 4), with team number then opaque ID as stable order within ties. Missing values rank null and sort last. The server ranks the whole eligible population before paging. The sample display of RP per QM does not authorize division by zero for an unplayed team. Acceptance: `RANK-01`, unequal match counts, ties, no results, null scores, corrections, and rank stability across page boundaries.

## Alliances

### events.alliances

- Method/path: `GET /v2/app/events/{eventId}/alliances`.
- Consumer: alliance list and selection states.
- Request: `eventId` only. No mutation, arbitrary prediction, or bracket-layout parameters.
- Success: `200`, `data: {event, selectionStatus, selectionScheduledAt, items, nextCursor:null, freshness}`. `selectionStatus=not_scheduled|scheduled|in_progress|published|not_applicable|unknown`; `selectionScheduledAt` is nullable. `items` contains the event's bounded ordered `Alliance[]`.
- Errors: missing event and common authentication/dependency errors. Partial selection is not a `409` or `500`.
- Consistency/cache: one selection/results revision; invalidate when membership, backup participation, selection timing, or playoff status changes. No report-derived authorization data is needed for official memberships.

```ts
type Alliance = {
  allianceId: string; number: number; name: string | null;
  members: { slot: number; role: "captain" | "pick" | "backup";
    pickOrder: number | null; participant: ParticipantRef | null; active: boolean }[];
  playoffStatus: "unknown" | "not_started" | "active" | "eliminated" | "finalist" | "winner";
  nextMatchId: string | null;
  eliminationMatchId: string | null;
  statusLabel: string | null;
};
```

Status labels, such as the designed “Playing in M12 next” or elimination round, derive from verified playoff state and supported format descriptors. The API provides IDs for navigating to existing Match Detail, not bracket coordinates. `nextMatchId` is null when unknown; an eliminated alliance must not retain an outdated next-match label. Acceptance: `ALLIANCE-01`, partial slots, unknown times, backup changes, unsupported format, and inconsistent upstream data retained as unknown rather than fabricated.

## Implementation and migration notes

Use current canonical event/match data as migration inputs, including the existing match timestamps, alliance scores, participant identity, and derived gap model in [the database schema](../../../packages/db/prisma/schema.prisma). Add explicit projection versions and identity mapping without exposing raw Prisma records. Requests use indexed/materialized reads and bounded DTO serialization; provider ingestion and prediction work run outside the endpoint. Validate the strict server-response p90 target in [performance architecture](../architecture/caching-and-performance.md), with the same source filtering and authorization work enabled as production.
