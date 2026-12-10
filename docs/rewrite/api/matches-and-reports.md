# Matches and Reports API

Base: `https://api.lovat.app/v2/app`. These proposed operations support [Match Detail and Raw Reports](../pages/matches-and-reports.md). They inspect existing submitted data and provide bounded user annotations; Collection capture and transport remain outside this phase. Inherit [API conventions](conventions.md) for session authentication, source authorization, success envelopes, problem responses, validators, pagination, and receipts.

## Shared identities and models

`matchId` identifies a canonical event match. `participantId` identifies a robot/team participating in that match/event context. `reportId` identifies one original report, not all reports for that robot-match. Ownership is a workspace, distinct from the observed team. Repeated visible reports must never be overwritten simply because they share a team and match.

```ts
type ReportAttribution = {
  sourceWorkspace: { workspaceId: string; displayName: string; teamNumber: number | null };
  scouter: { displayName: string; attributionKind: "named" | "shared_alias" | "unknown" };
  observedAt: string | null; submittedAt: string;
};
type ReportSummary = {
  reportId: string; participantId: string; matchId: string;
  captureRevision: string; reportSchemaVersion: string;
  attribution: ReportAttribution;
  reliability: "unverified" | "verified" | "flagged" | "bad_report" | "unknown";
  metric: null | { metricId: string; value: number | null; unit: string; precision: number };
  note: null | { text: string; revision: string; correctedAt: string | null };
  isFlaggedByMe: boolean;
};
type FlagState = { reportId: string; isFlagged: boolean; revision: string };
type NotesState = {
  reportId: string; text: string; revision: string;
  originalSubmittedAt: string; correctedAt: string | null;
  correctedBy: { displayName: string } | null; canEdit: boolean;
};
```

Attribution contains only permitted display identity. It does not expose user email, authentication subject, or private membership records. Global source reliability and the viewer's personal flag are different fields; mapping legacy reliability enum values to the new display enum is explicit in migration code. A personal flag does not rewrite that mapping or globally exclude a report from metrics.

All private reads require `reports:read` and visibility under the current session’s workspace/source grants. Analytical match/report lists resolve omitted source filters using the saved mode/items rules from [conventions](conventions.md#source-rule-contracts); explicit arrays replace only the source axis. The fixed match event/season bounds the selected observations by intersecting the saved tournament rule; opening a match does not override or rewrite that rule. INCLUDE-empty yields no sourced reports/metrics; it does not suppress independent official results or widen to all sources. An analytical read that needs a corrupt stored rule fails with `503 source_preferences_unavailable`. Report IDs cannot bypass that policy. A foreign or hidden report returns `404 resource_not_found`, including its timeline and annotations. An explicitly unauthorized `sourceWorkspaceIds` selection returns `403 source_scope_denied`. Cache identity includes viewer for personal flags, owning/active workspace, effective visibility revision, selected sources, and projection version. Recheck authorization before `304` and idempotent replay.

All GETs return the standard stable success envelope, `X-Request-Id`, strong ETag, and `Cache-Control: private, no-cache`. Per-request identifiers do not appear in successful cached JSON. Missing metric values are null with availability information, never fabricated zeros. Definition labels and values are derived from the report/match's recorded season, not the app's current default season.

## Match inspection

### matches.detail

- Method/path: `GET /v2/app/matches/{matchId}`.
- Consumer: pre/post-match initial load, alliance switch, and prediction scenario switch.
- Request: path ID and optional repeated `sourceWorkspaceIds` (maximum 50). The match fixes season/event identity. `focusTeamId` is client navigation state; both alliances are returned, so alliance switching requires no request.
- Success: `data: MatchDetail` below. An official result and report coverage can be independently available. Prediction absence is a data state, not a server exception.
- Errors: `404 resource_not_found`, `403 source_scope_denied`, and common service errors. Unsupported season metrics render a bounded unsupported section while official match data remains usable.
- Cache: official match/participant/results, report counts and aggregate values, latest note corrections, model revision, source visibility, and registry version. Materialize both alliance sections atomically.
- Acceptance: `MATCH-01`–`MATCH-05`; canonical score unchanged across alliance selection, incomplete participants, predictions without results, results without reports, source removal, and incoming corrected results.

```ts
type MatchDetail = {
  event: EventRef; match: MatchSummary; // events.md
  scope: { sourceWorkspaceIds: string[]; visibilityRevision: string };
  metricDescriptor: MetricDescriptor | null; // team.md; null when the season is unsupported
  alliances: {
    red: AllianceAnalysis;
    blue: AllianceAnalysis;
  };
  prediction: MatchPrediction;
};
type AllianceAnalysis = {
  participants: {
    participant: ParticipantRef;
    primaryMetric: MetricValue | null;
    reportCount: number;
    sources: {workspaceId:string;displayName:string;reportCount:number}[];
  }[];
  scoreComponents: {
    id:string;label:string;value:number|null;unit:string;
    origin:"official_alliance"|"reconciled_reports";definitionVersion:string;
  }[];
  notes: {items:ReportSummary[];nextCursor:string|null};
};
```

`notes.items` contains the first at most 20 visible reports with nonempty notes for that alliance. Its continuation cursor targets `matches.reports` with `alliance` and `hasNotes=true`; these filters are encoded in the cursor and must be sent unchanged. Participant aggregate values follow the same robot-match reconciliation policy as Team Lookup. The primary metric is season-configured; “Fuel Scored” is sample content. Official alliance score components and robot-derived components retain their distinct origins.

### Shared prediction projection

The same model service and versioned inputs support Strategy match overview, pre-match read model and the new hypothetical Match Predictor; hypothetical selection uses its own exact participant/build composition snapshot, without official schedule identity or rank scenarios. Screen adapters may rearrange fields, but must not compute separate conflicting forecasts. MatchCard's `prediction.redScore` and `blueScore` map directly from `MatchPrediction.score.red` and `.blue`; its model/version/time/input fields are copied, not regenerated.

```ts
type MatchPrediction = {
  status:"available"|"stale"|"pending"|"insufficient_data"|"unsupported";
  modelVersion:string|null; computedAt:string|null; inputRevision:string|null;
  score:{red:number|null;blue:number|null};
  outcome:{redWin:number|null;blueWin:number|null;tie:number|null};
  participantPredictions:{participantId:string;metricId:string;value:number|null;unit:string}[];
  rankScenarios:{
    alliance:"red"|"blue";outcome:"win"|"tie"|"loss";
    rankingDefinitionVersion:string;assumptions:string[];
    assumedBonusRankingPoints:number|null;
    items:{participantId:string;currentRank:number|null;predictedRank:number|null}[];
  }[];
};
```

Probabilities are fractions in `[0,1]`; when present, all three outcomes sum to one within the contract's numeric tolerance (`1e-6`). Do not hide nonzero draw probability by renormalizing two displayed outcomes without labeling the interpretation. Ranking scenarios are conditional estimates using one official-ranking snapshot and declared RP assumptions. For an unsupported qualification ranking model, `rankScenarios=[]`; for ordinary playoffs, no qualification RP scenarios are returned. An unsupported model has null scores/probabilities and no invented default confidence. Prediction jobs are asynchronous and never block interactive reads.

### matches.reports

- Method/path: `GET /v2/app/matches/{matchId}/reports`.
- Consumer: expanded participant report rows and continuation of match notes.
- Request: optional `participantId`, `alliance=red|blue`, `hasNotes=true|false` (omitted means all), registered numeric `metricId`, repeated `sourceWorkspaceIds`, cursor/limit. A participant filter must identify a participant in this match; if alliance is also supplied, they must agree. Default metric is the match projection's primary metric.
- Success: `data:{matchId,items:ReportSummary[],nextCursor,visibleReportCount}`. Count includes only the filtered authorized report set. Each row remains an original report; no implicit deduplication by scouter or source.
- Errors: `422 participant_not_in_match|incompatible_filter|metric_not_applicable`, common source/cursor errors. Empty match coverage is `200` with zero rows.
- Consistency/cache: stable order by participant station, submission time, report ID; cursor binds filters and capture/note/flag revisions. A note continuation uses the same source snapshot as its parent projection or explicitly restarts after cursor expiry.
- Acceptance: `MATCH-04`, independent reports with identical text, equal timestamps, revoked source, invalid participant, note correction, and all pagination bounds.

Report summary notes retain complete text up to the notes contract limit. Cap this endpoint's serialized response at 512 KiB and the initial match projection's embedded notes at 256 KiB combined across alliances. Emit fewer rows with a continuation cursor when the byte budget is reached, never truncate user prose without an explicit preview field. At least one maximum-size valid note fits within these budgets.

## Raw report

### reports.detail

- Method/path: `GET /v2/app/reports/{reportId}`.
- Consumer: Raw Report Overview and report entry from a note/categorical observation or the own-workspace Scouting Responses list.
- Request: report ID only. Source ownership is derived from the resource and must already be authorized; query parameters cannot select an unauthorized copy. This is direct inspection: saved analytical preference rules do not revoke access to an otherwise authorized report. It may be opened by ID even when excluded from current analytical selection, without modifying those rules. The same boundary applies to its timeline and permitted personal annotations/corrections; authorization remains mandatory on every request.
- Success: `data:ReportDetail` below. Metric groups use recorded schema and definition versions. The response includes validators for the canonical annotation resources, enabling a permitted control without a redundant first read.
- Errors: hidden/missing report `404`; unsupported captured schema produces a readable identity plus `metricsStatus=unsupported` rather than invented metrics. Irrecoverably invalid stored content yields `503 report_projection_unavailable` and a safe trace ID.
- Cache: capture revision, metric registry version, source policy, notes revision, viewer flag revision. No write side effects.
- Acceptance: `REPORT-01`, correct team/match/source identity, historical schema, user-private flags, authorized validator exposure, read-only external reports, and direct inspection of an authorized but preference-excluded report without changing analytical scope.

```ts
type ReportDetail = {
  reportId:string;captureRevision:string;reportSchemaVersion:string;
  event:EventRef;match:MatchSummary;participant:ParticipantRef;
  attribution:ReportAttribution;
  metricsStatus:"available"|"partial"|"unsupported";
  groups:{id:string;label:string;items:{descriptor:MetricDescriptor;result:MetricValue}[]}[];
  roles:{optionId:string;label:string}[];
  reliability:ReportSummary["reliability"];
  notes:NotesState & {resourceEtag:string};
  flag:FlagState & {resourceEtag:string};
  capabilities:{canFlag:boolean;canEditNotes:boolean};
};
```

Canonical notes and flag GET bodies do not include their own `resourceEtag`; it appears only when their validators are embedded in a parent projection. This avoids a self-referential serialized-body hash. The Overview page's aggregate ETag is not a valid notes/flag write precondition.

Canonical annotation `generatedAt` uses durable resource-version time; a virtual absent flag uses a stable identity baseline. Cache reconstruction alone must not change these canonical validators. After a successful correction/flag mutation, dependent GETs honor `X-Lovat-Min-Revision` as defined by the common conventions.

### reports.timeline

- Method/path: `GET /v2/app/reports/{reportId}/timeline`.
- Consumer: Raw Report Timeline tab.
- Request: report ID, cursor/limit. No start/end timestamps supplied by the client.
- Success: `data:{reportId,captureRevision,seasonDefinitionVersion,timingStatus,items,nextCursor}`; `timingStatus=available|partial|unavailable`. Items follow the schema below.
- Errors: common missing/visibility/cursor errors; unsupported event types use the generic item type rather than failing the complete report.
- Consistency/cache: immutable captured-event sequence and applicable descriptor version. Sort by original sequence, preserving equal or anomalous clocks. Overview and timeline expose capture revision so mixed snapshots can be detected.
- Acceptance: `REPORT-02`, equal timestamps, negative elapsed anomaly, missing start, historical event type, invalid event payload, and duplicate pages retried without duplicate rows.

```ts
type TimelineItem = {
  reportEventId:string;sequence:number;eventType:string;
  elapsedMs:number|null;phaseId:string|null;
  label:string; // escaped/descriptor-generated text, not executable HTML
  rendering:"known"|"unknown";
  anomalies:("clock_before_start"|"clock_out_of_order"|"missing_time"|"unknown_type")[];
};
```

Use signed finite elapsed milliseconds when a reference exists; anomalous negatives remain data quality evidence, not silently clamped values. The display may show “timing anomaly” alongside a readable event. Provider/collector payloads are not returned indiscriminately; explicit descriptor adapters project permitted fields into labels. No captured-event mutation endpoint is added.

## Current-user report flag

### reports.flag.get

- Method/path: `GET /v2/app/reports/{reportId}/flag`.
- Consumer: canonical flag read and conflict recovery.
- Authorization: current user can read their annotation only while the report is visible.
- Request: ID only; no user/workspace selector.
- Success: `200`, `data:FlagState`, canonical ETag. An absent row has a stable virtual false state and validator.
- Errors/cache: common missing/authorization errors; private viewer/report/source-visibility cache. A flag never keeps a revoked report accessible.
- Acceptance: `REPORT-03`; different viewers receive independent states and validators; hidden report remains `404`.

### reports.flag.set

- Method/path: `PUT /v2/app/reports/{reportId}/flag`.
- Consumer: existing report flag control and durable offline replay.
- Authorization: `reports:flag` for a member or admin viewing the report. External-source reports may be personally flagged; their source-owned content/reliability is not changed. This is the documented personal self-service exception, not a shared edit permission. Do not call the legacy flag-count handler, which can change shared reliability; see [migration evidence](../architecture/legacy-compatibility.md#verified-existing-code).
- Request: exact JSON `{"isFlagged":true}` or false; required canonical `If-Match` and `Idempotency-Key`.
- Success: `200`, `FlagState` and new ETag; already-desired state is a no-op preserving revision. Transactionally persist annotation, revision, receipt, and outbox. No source report fields change.
- Errors: `403 permission_denied`, `404 resource_not_found`, `428 precondition_required`, `412 revision_conflict`, `409 idempotency_mismatch|operation_in_progress`.
- Cache: invalidate this viewer's flag and report/list projections containing personal flags. Global shared metrics are unaffected unless a separately explicit personal-filter policy requests that exclusion.
- Acceptance: `REPORT-03`, `REPORT-04`; concurrent devices, absent false state, same-key concurrent retries, stale offline write, failed transaction, and revoked source during replay.

Example:

```http
PUT /v2/app/reports/rpt_demo/flag
Authorization: Bearer <token>
X-Lovat-Session: <session>
If-Match: "flag-v3-example"
Idempotency-Key: 6f8b4c0f-fb64-4b17-8547-0c9f8538d35b
Content-Type: application/json

{"isFlagged":true}
```

Repeated delivery of this exact action returns its receipt after current authorization; it does not toggle the boolean again. A changed body under that key returns `409 idempotency_mismatch`.

## Report note correction resource

### reports.notes.get

- Method/path: `GET /v2/app/reports/{reportId}/notes`.
- Consumer: existing note correction control, canonical validator retrieval, and conflict recovery.
- Authorization: report-read visibility. `canEdit` is true only for authorized management in the report's owning workspace; an admin in a recipient workspace does not acquire it.
- Request: ID only.
- Success: `200`, `data:NotesState`, canonical ETag. Empty original text is an empty string, not null; the resource exists logically even when no correction has been made.
- Errors/cache: standard missing/visibility errors; note revision, source policy, and role-derived capability are cache dependencies.
- Acceptance: `REPORT-03`, `REPORT-04`; original and corrected text, empty notes, corrected-by display redaction, and role downgrade before `304`.

### reports.notes.update

- Method/path: `PATCH /v2/app/reports/{reportId}/notes`.
- Consumer: save from an existing authorized report-note editor; no new standalone editor page is specified. Corrections are online-only; offline edits remain a durable local draft and require an explicit online Save, never automatic queued submission.
- Authorization: `reports:manage`, owning workspace, and admin role by default. Deny corrections to a shared external report even when visible. The server derives actor and owner; body actor/workspace fields are rejected. Members always receive `403 permission_denied` on a visible report correction, including valid-ETag and idempotent-replay requests. The legacy own-source role boundary is retained, while the [old in-place note update](../architecture/legacy-compatibility.md#verified-existing-code) is replaced with the revisioned correction model.
- Request: `{"text":"Corrected note text"}` only. Maximum 10,000 Unicode code points, preserve intentional newlines, reject NUL/control characters other than line/tab separators, normalize CRLF to LF. Empty string intentionally clears the displayed correction value. Required `If-Match` from `reports.notes.get` or its embedded `resourceEtag`, and `Idempotency-Key`.
- Success: `200`, updated `NotesState`, ETag. In one transaction append an immutable correction record linking original, actor, base revision, timestamp, and new text; advance current note revision; write receipt and outbox. Original captured note remains retained. Equal normalized text is a no-op with no duplicate correction.
- Errors: `422 invalid_note`, `403 permission_denied`, `404 resource_not_found`, `428 precondition_required`, `412 revision_conflict`, and idempotency conflicts. No partial correction on any failure.
- Cache: invalidate report detail, canonical notes, match notes, Team Notes, and any explicitly note-dependent projection. Captured timeline stays unchanged. Do not invalidate every metric if none depends on notes.
- Acceptance: `REPORT-04`; permission matrix across own/shared workspaces, concurrent editors, Unicode/size bounds, intentional clear, rollback, duplicate delivery, and local draft retained after conflict.

On `412`, return the standard safe problem, not a silently merged note. The client fetches the canonical current note with fresh authorization and retains the unsaved draft for explicit reconciliation. Example problem:

```json
{
  "type":"https://api.lovat.app/problems/revision-conflict",
  "title":"This note changed","status":412,"code":"revision_conflict",
  "detail":"Reload the current note before saving your correction.",
  "requestId":"req_example"
}
```

The error frame uses that correlation value for support, without displaying internal errors or sensitive note text. No note content belongs in tracing, audit event payloads outside the protected correction store, PostHog, or general application logs.

## Required integration evidence

Contract tests cover every operation, shared score DTO compatibility, nullable values, known/unknown timeline events, request limits, and stable serialized responses. Database integration tests run the complete permission matrix with own reports, two shared sources, revoked sources, member/admin roles, personal flags, and concurrent note corrections. Mutation tests prove receipt/outbox atomicity and rollback rather than only mocking a successful handler. Client tests cover cached/offline inspection, pending flag persistence, conflict recovery, and revalidation of a corrected official result. The server latency benchmark uses actual source-filtered read models and excludes provider/model calls by architecture, not by disabling authorization. See [testing](../quality/testing.md) and [performance](../architecture/caching-and-performance.md).
