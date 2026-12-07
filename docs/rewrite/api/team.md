# Team API

Base: `https://api.lovat.app/v2/app/team`. These proposed contracts support [Team Lookup](../pages/team-lookup.md). Singular `/team` is intentional and remains distinct from workspace membership. Common authentication, conditional requests, errors, schemas, and mutation receipts follow [API conventions](conventions.md).

## Shared scope and value contract

Every analytical GET accepts `season`, repeated `eventIds` (maximum 20), repeated `sourceWorkspaceIds` (maximum 50), and optional `robotBuildId`. Omission resolves saved `teamSourceRule`/`tournamentSourceRule` mode/items preferences against the authorized universe; supplied arrays replace only their named axis; an explicitly supplied filter never silently expands to a broader population. `teamId` is an opaque competition-team identity. A build must belong to that team and season. Events must belong to the resolved season. Return `422 incompatible_scope` for inconsistent combinations, `403 source_scope_denied` for unauthorized sources, and `404 resource_not_found` for hidden/missing resources. A valid INCLUDE-empty saved rule produces empty resolved observation arrays and unavailable scouting metrics, not a scope error or all-source fallback; independently public facts can still render. Stored malformed rules fail with `503 source_preferences_unavailable`. See [legacy compatibility](../architecture/legacy-compatibility.md) for numeric source-team/tournament-key mapping. The client cannot select a workspace by changing the subject team.

All readable observations are first filtered by authorized ownership/sharing, then by requested source and build/event scope, and only then aggregated. This order applies to sample counts, comparisons, ranks, chart points, source labels, history, and note excerpts. A source ID in a query or cursor does not grant permission. Every result includes its resolved scope; the UI does not guess which defaults the server applied.

```ts
type TeamScope = {
  season: number; eventIds: string[]; sourceWorkspaceIds: string[];
  robotBuildId: string | null; visibilityRevision: string;
  aggregationPolicyId: string; definitionRevision: string;
};
type Availability = "available" | "missing" | "insufficient_data" | "unsupported" | "pending";
type Samples = {
  reportCount: number; matchCount: number; excludedReportCount: number; missingMatchCount: number;
};
type MetricDescriptor = {
  metricId: string; definitionVersion: string; label: string; shortLabel: string;
  categoryId: string; unit: string; precision: number;
  direction: "higher" | "lower" | "neutral";
  renderer: "numeric" | "categorical";
  relatedMetricIds: string[];
  definitionText: string;
};
type MetricValue = {
  value: number | null; availability: Availability; reasonCode: string | null;
  samples: Samples;
  rank: null | { position: number; population: number; scopeLabel: string; method: string };
  provenance: {
    origin: "lovat" | "tba" | "statbotics" | "match13" | "form";
    definitionVersion: string; inputRevision: string; updatedAt: string | null;
  };
};
```

`TeamScope.eventIds` and `sourceWorkspaceIds` are resolved response arrays and may validly be empty after an INCLUDE-empty rule. They are not constrained to nonempty request-array syntax; do not reinterpret an empty response scope as omitted/all.

`value` is finite when available and null otherwise. Display formatting comes from `MetricDescriptor`, not hardcoded card logic. Precision is 0–6; counts are non-negative integers. “Zero,” “missing,” and “unsupported” remain distinct. Comparison and tie rules are definition-versioned. `Samples.reportCount` counts included visible raw reports, while `matchCount` counts distinct robot-match observations after reconciliation. Provider metrics use appropriate source sample counts and must not invent report counts; use zero reportCount with the origin identifying the provider.

The first implementation uses a plain TypeScript registry of reviewed descriptors and compute functions. No MDEF, arbitrary formulas, query execution language, or Analysis Studio resource is included. Every function has a documented report-reconciliation policy, match aggregation, missing-data policy, and season applicability. Adjusted Lovat scoring remains unavailable until an approved adjustment definition is implemented and tested.

All analytical GETs require an authenticated member/admin with report-read access for private data and return `200` plus strong ETag, `Cache-Control: private, no-cache`, `X-Request-Id`, and the standard stable success envelope. `304` is permitted only after current authorization. Cache keys include team/build/event/source scope, viewer where personalized annotations affect output, active workspace, visibility revision, metric/season definition, and input data revision. See [cache architecture](../architecture/caching-and-performance.md). Errors from conventions apply in addition to those named below.

## Overview

### team.overview

- Method/path: `GET /v2/app/team/{teamId}/overview`.
- Consumer: initial Overview, deep links, and refresh.
- Request: shared scope only. No arbitrary provider URLs or model prompt.
- Success: `data: TeamOverview`; no side effects or synchronous third-party/model calls.
- Errors: shared scope errors; unknown team; complete projection unavailability `503 projection_unavailable`. A missing individual provider returns section availability rather than failing the whole page.
- Cache: team identity/media, official rank/record, selected provider metric revisions, report metrics, history artifact, and user favorite projection.
- Acceptance: `TEAM-01`, `TEAM-02`, `TEAM-09`; partial provider failure, correct authorized `304`, scope changes, and unavailable history.

```ts
type TeamOverview = {
  team: TeamRef; // defined in events.md
  participantIds: string[]; scope: TeamScope;
  photoMediaId: string | null;
  official: {
    eventId: string | null; rank: number | null;
    record: { wins: number; losses: number; ties: number } | null;
  };
  metrics: { descriptor: MetricDescriptor; result: MetricValue }[];
  history: {
    state: "available" | "pending" | "unavailable";
    text: string | null; generatedAt: string | null; authoring: "generated" | "curated" | null;
    sources: { title: string; url: string; retrievedAt: string }[];
  };
  scoreSeries: {
    definitionVersion: string; unit: string;
    items: { matchId: string; eventId: string; label: string;
      total: number | null; auto: number | null; teleop: number | null }[];
    truncated: boolean;
  };
  favorite: FavoriteState & {resourceEtag:string};
};
```

The service reads official standings from stored event snapshots. The current overview returns explicit unavailable states for provider metrics, history, and media when the corresponding projections are absent. The raw score graph uses unadjusted season measurements.

The initial graph contains at most 100 chronological robot-match observations for the active scope. `truncated=true` directs a full history drill-down to `team.metric.detail`; it never pretends the displayed subset is the aggregate population. `official` is event-scoped; a multi-event season scope returns no blended official rank. History sources must be validated citations, and generation is a worker operation. The five designed headline metrics are stable registry IDs for raw score, adjusted score, OPR, EPA, and xP; missing provider data leaves an unavailable value rather than removing its meaning.

## Lovat metric grid and detail

### team.metrics

- Method/path: `GET /v2/app/team/{teamId}/metrics`.
- Consumer: Data → Lovat Match Scouting → Metrics.
- Request: shared scope; no cursor for the finite season registry.
- Success: `data: {team, scope, sourceSummary:{reportCount,matchCount}, groups}`. Each group is `{categoryId,label,order,items:[{descriptor,result}]}`; at most 200 configured metrics. Only applicable descriptors appear; a metric can remain present with unavailable result.
- Errors: shared errors; `422 unsupported_season` when no registry can describe this season at all. A configured season with no observations returns groups with missing results or the documented empty projection.
- Cache: report revisions, authorized source policy, registry version. Batch read all visible cards; no per-metric database query loop.
- Acceptance: `TEAM-02`, `TEAM-03`, `TEAM-07`; bounded schema, empty data, source exclusion before counts, and multiple reports per match.

The Metrics route uses the analysis engine's season registry, competition tie ranks, and per-metric Redis entries. Ranking includes only teams with a finite value from the same selected reports and events. Training attempts stay outside sample counts. The route checks the report revisions and source grants again after analysis, before returning a response or a conditional hit. The 2026 v1 registry continues to read the legacy capture store.

### team.metric.detail

- Method/path: `GET /v2/app/team/{teamId}/metrics/{metricId}`.
- Consumer: numeric detail, related Total/Auto/Teleop switch, complete Overview chart history.
- Request: shared scope plus cursor/limit. `metricId` must be an applicable registered numeric metric. No arbitrary SQL/expression input.
- Success: `data: {team,scope,descriptor,summary,comparison,items,nextCursor}`. `summary` is `MetricValue`. `comparison` is `{value:number|null, availability, eligibleTeamCount:number, definitionText:string, difference:number|null}`. Each item is `MetricObservation` below.
- Errors: `404 metric_not_found`; `422 renderer_mismatch` for a categorical ID; shared pagination/scope errors.
- Cache: comparison population and all its authorized input revisions, not just this team's reports. Sort by event start, event ID, official match order, then participant ID. Cursor binds this full comparison definition and source policy.
- Acceptance: `TEAM-03`, `TEAM-04`; exact-before-rounding difference, equal-team comparison weighting, zero samples, chronology, and cross-page snapshot consistency.

```ts
type MetricObservation = {
  observationId: string; eventId: string; eventLabel: string;
  matchId: string; matchLabel: string; participantId: string; robotBuildId: string | null;
  value: number | null; availability: Availability;
  reportCount: number; reportIds: string[]; reportIdsTruncated: boolean;
};
```

Report ID arrays are capped at 100; when more contribute, expose `reportIdsTruncated:true` and use `matches.reports` to inspect the full set. `comparison.value` is the mean of eligible team aggregates in the resolved comparison population, not a mean of every raw report. `difference=summary.value-comparison.value` before rounding; null if either side is unavailable. The Figma placeholder arithmetic is not authoritative.

## Breakdowns

### team.breakdowns

- Method/path: `GET /v2/app/team/{teamId}/breakdowns`.
- Consumer: Data → Breakdowns.
- Request: shared scope.
- Success: `data: {team,scope,items:BreakdownSummary[],nextCursor:null}`; the bounded registry has at most 200 breakdowns. Each summary contains `metricId`, `definitionVersion`, `label`, `selectionKind`, `denominatorKind`, `answeredCount`, `missingCount`, and `options:[{optionId,label,count,share}]`.
- Errors: shared errors and unsupported season.
- Cache: same authorized report and definition dependencies as Metrics.
- Acceptance: `TEAM-05`, including option renames, single-choice missing answers, multiple roles per report, and fractions that do not sum to one because selection is multiple.

`share` is a finite fraction 0–1, not an already formatted percentage. It is null if the denominator is zero. `denominatorKind` is `robot_match|report|answered_response`, explicitly selected by the definition. Counts and shares never switch between these denominators silently. A role report may select several options; its summary need not total 100%. Mutually exclusive categories use the reconciled observation policy rather than voting percentages from mixed sources without explanation.

The 2026 multi-select breakdowns count each option independently among answered reports. An empty registered selection contributes an answered report with zero selections. Single-choice breakdowns use a majority of answered reports within each robot-match. A match with no majority contributes to the missing count.

### team.breakdown.detail

- Method/path: `GET /v2/app/team/{teamId}/breakdowns/{metricId}`.
- Consumer: categorical detail and option chips.
- Request: shared scope; repeated `optionIds` (at most 20 unique registry IDs, OR within this field), cursor/limit. Unknown option IDs return `422 invalid_option`.
- Success: `data: {team,scope,summary,items,nextCursor}`; `summary` is `BreakdownSummary`. Items are `{observationId,eventId,eventLabel,matchId,matchLabel,selectedOptionIds,reportId,attribution}`. Original report observations retain source/scouter attribution rather than masquerading as the reconciled match aggregate.
- Errors: `404 metric_not_found`, `422 renderer_mismatch`, option and shared pagination errors.
- Cache: includes option filter and source policy; stable order by event, match, report ID. Summary stays for the whole scoped breakdown while items reflect option selection; response declares `filteredObservationCount` only when cheaply materialized.
- Acceptance: `TEAM-05`, OR filtering, report visibility removal, stable cursor with duplicate match/scouter names, and original report navigation.

## Notes

### team.notes

- Method/path: `GET /v2/app/team/{teamId}/notes`.
- Consumer: Lovat Notes tab.
- Request: shared scope plus cursor/limit. This endpoint returns scouting-report notes; selected custom-form text uses `forms.responses.list` with a question filter.
- Success: `data: {team,scope,items:TeamNote[],nextCursor}`. Empty/whitespace-only report notes are omitted. Text remains unchanged except authorized correction selection and safe display normalization; no automatic summarization.
- Errors: shared scope/cursor errors. An empty authorized set is `200` with no items.
- Cache: report-note correction revision and source visibility. Order by event, match display order, report ID, stable across equal labels.
- Acceptance: `TEAM-07`, duplicate text with different authors retained, redacted shared author identity, corrected note provenance, and no analytics/log content capture.

```ts
type TeamNote = {
  noteId: string; reportId: string; eventId: string; eventLabel: string;
  matchId: string; matchLabel: string; text: string;
  attribution: ReportAttribution; // matches-and-reports.md
  noteRevision: string; correctedAt: string | null;
  canEditNotes: boolean;
};
```

Open the original report to obtain its canonical notes resource validator before editing. A note list's ETag is not a note write precondition.

## Custom form source projection

### team.forms

- Method/path: `GET /v2/app/team/{teamId}/forms`.
- Consumer: Data source selection, single-response form, multiple-response form, and shared question renderer.
- Request: shared scope, optional `formId`, `formVersionId`, `questionId`, cursor/limit. `formVersionId` and `questionId` require `formId`; versions/questions must belong to it. Without `formId`, list available authorized form sources. With it, return that source's question summaries. `questionId` narrows the summary used by an existing numeric/category/text/media detail renderer.
- Success: discriminated `data` shape below. All summaries include only individual team-subject responses within scope. An alliance response cannot become an individual robot measurement merely because the alliance contains the team.
- Errors: `404 resource_not_found` for an inaccessible form/version/question; `422 incompatible_scope` or `incompatible_question_versions`; common cursor errors.
- Cache: form publication/schema, response corrections, source grants, selected team/build, and form data revision. Revalidate a summary when `forms.responses.list` reports a different `formDataRevision`.
- Acceptance: `TEAM-06`, response visibility, single/multiple state transition, incompatible versions/scales, unanswered questions, photo access revocation, and original response navigation.

```ts
type TeamFormsData =
 | { kind: "sources"; team: TeamRef; scope: TeamScope;
     items: {formId:string;title:string;visibleResponseCount:number}[]; nextCursor:string|null }
 | { kind: "form"; team: TeamRef; scope: TeamScope;
     form: {formId:string;title:string;visibleResponseCount:number;mode:"empty"|"single"|"multiple"};
     formDataRevision:string; items:QuestionProjection[]; nextCursor:string|null };
type QuestionProjection = {
  questionId:string; label:string; formVersionIds:string[];
  renderer:"numeric"|"categorical"|"text"|"media";
  answeredCount:number; missingCount:number;
  value: NumericAnswerSummary | CategoricalAnswerSummary | TextAnswerSummary | MediaAnswerSummary;
};
type NumericAnswerSummary = {
  kind:"numeric"; mean:number|null; minimum:number|null; maximum:number|null;
  unit:string; scale:null|{minimum:number;maximum:number;step:number};
};
type CategoricalAnswerSummary = {
  kind:"categorical"; selectionKind:"single"|"multiple";
  options:{optionId:string;label:string;count:number;share:number|null}[];
};
type TextAnswerSummary = {kind:"text"; previewResponseId:string|null; preview:string|null};
type MediaAnswerSummary = {kind:"media"; items:{mediaId:string;responseId:string}[]; truncated:boolean};
```

Text previews are limited to 500 Unicode code points; media summaries to 12 authorized items. Original content remains available through the Forms response. Incompatible historical question meaning or scale yields separate version groups, not a blended mean; `formVersionIds` lists only compatible versions for that group. A multiple-select share divides by answered responses and may sum above one. The numeric mean is based on answered responses, not all team matches. Single-response mode uses the exact answer (mean/min/max coincide for numeric answers), with provenance obtainable from the original response.

Underlying observation lists use `forms.responses.list`: `GET /v2/app/forms/{formId}/responses` with the same scope, `teamId`, `questionId`, optional `formVersionId`, `answerState`, repeated `optionIds`, and inclusive rating bounds. `answerPreview` drives the reused renderer. Selecting a row uses `forms.responses.get`: `GET /v2/app/forms/{formId}/responses/{responseId}`. No extra custom-question page or MDEF endpoint is introduced. Exact Forms contracts live in [Forms API](forms.md).

## Team match history

### team.matches

- Method/path: `GET /v2/app/team/{teamId}/matches`.
- Consumer: Matches tab.
- Request: shared scope; `level=qualification|playoff|practice` (default qualification), cursor/limit.
- Success: `data:{team,scope,items:MatchSummary[],nextCursor}`; shared card schema from [Events API](events.md). Include scheduled and played matches for the actual participant/build mapping. Do not emit gap items.
- Errors: shared scope/cursor errors; a valid team with no matches returns an empty list.
- Cache: participation, result, prediction, report coverage, and selected source revisions. Order by event start/event ID and official display order/match ID. Counts reflect only visible reports; official matches are not removed merely because scouting is absent.
- Acceptance: `TEAM-01`, `TEAM-08`, qualification/playoff separation, no session-gap rows, future predictions labeled, and focused-team alliance selection.

Team match history reads authoritative schedule and report coverage for the resolved scope and returns a validator and snapshot-bound cursor. Current imports provide team and event participation. Build-specific requests return `422 incompatible_scope` until durable builds are available. Match predictions appear as unavailable while the prediction projection is pending.

## User favorite resource

### team.favorite.get

- Method/path: `GET /v2/app/team/{teamId}/favorite`.
- Consumer: existing favorite control, conflict recovery, and offline synchronization.
- Authorization: authenticated user may read their own favorite state for a visible team; another user's state cannot be requested.
- Request: team ID only; no source or event filters because the preference targets the stable team.
- Success: `200`, `data:FavoriteState`, canonical ETag; virtual absent state is a stable false value with a validator. A parent projection may embed that validator as `resourceEtag`; the canonical body does not hash its own ETag field.
- Cache/errors: private user/session scope, invalidated by that user's favorite update; standard `401`, `404`, `429`.
- Acceptance: `TEAM-10`; absent false state has a stable validator, another user's favorite is never returned, parent-embedded and canonical validators agree, and cache refill preserves unchanged bytes.

```ts
type FavoriteState = {teamId:string;isFavorite:boolean;revision:string};
```

Canonical favorite `generatedAt` comes from the durable resource version time, not cache-fill time. A virtual false state uses a stable identity baseline time. Rebuilding a cache cannot change a write precondition without a semantic resource change.

### team.favorite.set

- Method/path: `PUT /v2/app/team/{teamId}/favorite`.
- Consumer: select/deselect favorite; queued desired-state replay.
- Authorization: current user's own preference only.
- Request: exact body `{"isFavorite":true}` or false; required `If-Match` from the canonical favorite resource and `Idempotency-Key`.
- Success: `200`, updated `FavoriteState` with ETag; identical desired state is a no-op with the same resource revision. Commit preference/revision/receipt/outbox atomically. Emit product analytics once after durable success.
- Errors: `428 precondition_required`, `412 revision_conflict`, `409 idempotency_mismatch|operation_in_progress`, and common permission errors. A conflict returns no private state from another user.
- Cache: invalidate that user's favorite and any personalized team/Home projection that includes it. Shared team facts remain reusable.
- Acceptance: `TEAM-10`; rapid toggles coalesced client-side, concurrent devices, same-key replay, offline process restart, revocation, and false virtual-state initialization.

An offline command records its user/workspace context, desired boolean, base validator, and stable key. Do not let an old queued “favorite” overwrite a newer deliberate removal on another device: refresh after `412` and reconcile intent explicitly. Favorites are ordinary preferences and do not grant access to a team or its private sources.

## Example value and verification requirements

Example metric result inside a standard success envelope:

```json
{
  "value":65.2,"availability":"available","reasonCode":null,
  "samples":{"reportCount":9,"matchCount":7,"excludedReportCount":1,"missingMatchCount":0},
  "rank":{"position":4,"population":42,"scopeLabel":"Selected event","method":"competition_rank"},
  "provenance":{"origin":"lovat","definitionVersion":"scoring-v1","inputRevision":"input_demo","updatedAt":"2027-03-01T18:00:00Z"}
}
```

All endpoint contracts require schema tests, source/tenant authorization integration tests, stable materialization/ETag checks, historical season fixtures, and local/remote projection parity. Each private comparison query must be tested with a source that becomes inaccessible between pages. The unchanged success body must not contain a per-request timestamp or request ID. Performance tests use real authorization and aggregation projections; they must not substitute an empty handler to claim the server latency target. See [testing](../quality/testing.md).
