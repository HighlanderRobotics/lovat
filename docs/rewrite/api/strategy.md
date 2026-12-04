# Strategy, plan notes and whiteboards API

Supporting resource contracts for [current Strategy pages](../pages/strategy.md). Inherit [API conventions](conventions.md). Current designs now include saved plans, custom match predictor, alliance viewer and predicted qualification rankings; no AI authoring or live-collaboration endpoint is included. A read never creates a plan or board.

## Shared schemas

`Plan` contains `planId`, `workspaceId`, `matchId`, `eventId`, `season`, `participants:{red:Array<{station:number,participant:ParticipantRef}>,blue:Array<{station:number,participant:ParticipantRef}>}`, `scheduleRevision`, `createdScheduleRevision`, `phaseCatalogVersion`, `phases:[{phaseId,label,order,fieldAssetId}]`, `createdBy`, `createdAt`, `updatedAt`, `revision` and effective `capabilities`. `ParticipantRef` is the canonical [Events](events.md) model, including participant ID, team and robot build; prediction rows join by participant ID, never array index. Strategy overview adds the shared `MatchPrediction` from [Matches](matches-and-reports.md), with its own model/input revision and unavailable states. Prediction fields never become editable plan data.

`Board` contains `boardId`, server-derived `workspaceId`, `planId|null`, `phaseId|null`, `ownerUserId`, `visibility:"workspace"|"private"`, `season`, `fieldAssetId`, `fieldAssetVersion`, `coordinateVersion`, `objects`, `revision`, `updatedAt`. A plan board inherits workspace visibility; a quick board is marked private and is accessible to admins in its owning workspace. Creator attribution does not grant a member access or prevent another workspace admin from managing it. Objects are ordered discriminated records:

```ts
type BoardObject =
  | { id: string; kind: 'stroke'; color: 'neutral' | 'red' | 'yellow' | 'green' | 'blue';
      width: number; points: Array<{ x: number; y: number; pressure?: number }> }
  | { id: string; kind: 'robot'; teamId: string; x: number; y: number; rotation: number };
```

Coordinates and optional pressure are finite `[0,1]`; rotation is degrees normalized `[0,360)`. Width is normalized to field width, proposed range `0.001–0.03`. At most 2,000 objects, 5,000 points per stroke and 50,000 total points, subject to the stricter 1 MiB serialized request cap. Object IDs are stable and unique; robot team IDs must be eligible participants for a plan board. Do not accept arbitrary SVG, HTML, scripts, URLs or executable drawing commands. The eraser changes/removes objects; it is not a perpetual unbounded deletion trail in the saved payload.

`PlanNote` is `{noteId,planId,teamId,text,revision,updatedAt,updatedBy,participantStatus:"current"|"detached"}`; text is plain Unicode, 0–4,000 characters. A canonical note/board does not include its own ETag in its payload. Lists may embed child validators alongside child summaries. No wire field contains local undo stacks, queued operations or device-only save state.

Admins and members receive `strategy:read` for plans, their boards, and partner notes in the active workspace. Only current admins receive `strategy:write`; creating a plan or quick board, saving vectors/notes, and acknowledging a changed schedule require that capability. Members never gain editing rights from creator identity or a cached capability response. Admins may read/manage every server-persisted plan and board in their workspace, including another creator's private quick board. Members have no access to private quick boards, including ones they created before demotion. Workspace role does not grant cross-workspace access or another source's unshared analytical data.

Source-dependent predictions additionally enforce analytical source visibility. A member's direct mutation request against a readable plan returns `403 permission_denied`; inaccessible private/foreign resource IDs return `404 resource_not_found`. Plan/board/note creates and ordinary content saves are queueable only for admins and remain subject to current server reauthorization. A role change blocks pending commands and stops autosave. Replays and idempotency-receipt delivery recheck authorization before returning protected results; prior creator identity, a cached read lease, or a previous successful write cannot authorize a member's new write. No privilege or destructive operation is queued.

### strategy.home

**Route:** `GET /v2/app/strategy/home`

Auth: `strategy:read` in the active workspace. Query optional `eventId`, otherwise saved current event. Returns `200 {event,ownTeam,nextMatch|null,recentPlans:[{planId,matchId,label,updatedAt}],recentQuickBoardId|null,toolAvailability}`. `nextMatch` is `null | {match:MatchSummary,planId:string|null}` using the [Events match schema](events.md); `planId` is the existing plan visible to the caller or null, discovered without creating a resource. Members use the existing plan when present and the designed Match Detail when absent. `recentQuickBoardId` is null for members, with Quick Whiteboard unavailable in `toolAvailability`; for admins it resumes the caller's most recent accessible quick board. Limit recent plans to 12 with `hasMore` and link to strategy.plans.list. Tool availability reports current designed tool and model capability separately; unsupported model is an explicit unavailable state. The next match derives from official schedule/status, not the latest plan or client clock alone. Strong private ETag depends on schedule, own-team context, plan list and capabilities. Test no next match, no event, corrected schedule, member routing with/without an existing plan, private quick-board metadata redaction, and read-without-creation.

### strategy.createPlan

**Route:** `POST /v2/app/strategy/plans`

Body `{matchId}`; current active-workspace admin with `strategy:write`, Idempotency-Key. Members receive `403 permission_denied` even when the plan already exists; this POST is not a member lookup route. Create one plan per `(workspaceId,matchId)`, including valid season phase board shells and participant note shells in one transaction or a resumable idempotent initialization. Return `201 Plan` with Location for a new plan, or `200 Plan` for the already existing same-workspace plan; do not duplicate it under a new key. Derive event/season/participants server-side. `404` inaccessible match, `409 unsupported_season` if no valid field/phase configuration. Test two-device concurrent creation, partial initialization recovery and no caller-supplied ownership.

### strategy.getPlan

**Route:** `GET /v2/app/strategy/plans/{planId}`

Query optional repeated `sourceWorkspaceIds` (maximum 50), exactly as `matches.detail`; match identity fixes event/season and the reviewed model fixes its training/input-event policy. No independent event filter is accepted. Returns `200 {plan:Plan,prediction:MatchPrediction,scope:{sourceWorkspaceIds:string[],visibilityRevision:string},scheduleChange:null|{previousRevision,currentRevision,detachedTeamIds,acknowledgedByCaller:boolean}}`. Prediction and plan revisions stay distinct. Private ETag represents the whole projection and caller acknowledgement; it is not used to update a board or note. If prediction is unavailable, plan content still renders. Test same prediction values/revision as Match detail under identical source scope, red/blue participant identity, schedule changes and source redaction.

### strategy.boards

**Route:** `GET /v2/app/strategy/plans/{planId}/boards`

Returns `{items:[{boardId,phaseId,label,order,fieldAssetId,previewMediaId|null,revision,resourceEtag,updatedAt}],phaseCatalogVersion}`; bounded by the season's phase list, at most 16. The preview can lag the vector state and includes its own revision when present. Missing preview never means an empty board. Cache privately by plan/board revisions; not a paginated generic media collection. Test stable phase ordering, board-level tag correctness and preview/version mismatch fallback.

### strategy.getBoard

**Route:** `GET /v2/app/strategy/boards/{boardId}`

Returns canonical `200 Board`/`304` and its stable strong ETag. Validate active workspace and `strategy:read`; a private quick board additionally requires the current admin role, irrespective of its creator. Resolve field metadata through a trusted versioned asset catalog; signed asset links use the media contract. Maximum response 1 MiB for vector content plus bounded metadata; definitions over the limit cannot have been accepted. Test admin access to another creator's same-workspace quick board, member/private-board denial, cross-workspace isolation, cache refill tag stability and all coordinate/orientation fixtures.

### strategy.saveBoard

**Route:** `PUT /v2/app/strategy/boards/{boardId}`

Body `{fieldAssetVersion,coordinateVersion,objects,scheduleRevision?}`; `scheduleRevision` is required for a plan board and forbidden for a standalone quick board. Current workspace admin with `strategy:write`, board If-Match, Idempotency-Key; quick-board ownership never bypasses the role check. Return `200 Board` with new revision/ETag and parent data revision. For plan boards, atomically verify the current schedule revision and the caller's required acknowledgement before accepting any edit. Validate the entire document before an atomic replacement. Enqueue preview generation after commit; drawing save does not wait for image rendering. `422 invalid_board`, `413 payload_too_large`, `409 field_version_changed|schedule_changed|schedule_acknowledgement_required`, `412 revision_conflict`.

Coalesce local changes and save at most once per second while actively editing; flush local state immediately at gesture completion. Do not send an entire board for every point. Preserve local undo/redo independently. Test erase, undo-to-earlier-content as a new revision, two-device conflict, replay after timeout, oversized input and worker-preview failure without losing vectors.

### strategy.createQuickBoard

**Route:** `POST /v2/app/strategy/quick-boards`

Body `{season,fieldAssetVersion?}`; current workspace admin with `strategy:write` and Idempotency-Key. Derive workspace/creator from the current session, never the body. Return `201 Board` with `planId:null`, `phaseId:null`, private visibility and empty objects. Use the season's trusted default field asset when omitted. Quick Whiteboard resumes `recentQuickBoardId` when available; it creates only when no recoverable board exists or a later designed explicit-new action requests it. Offline creation remains a local draft until this endpoint succeeds. Test no accidental creation on GET/home refresh or member entry, member POST denial, workspace ownership, same-workspace admin visibility, and missing season assets.

### strategy.notes

**Route:** `GET /v2/app/strategy/plans/{planId}/notes`

Query `alliance:red|blue` required. Return `{items:[PlanNote & {resourceEtag}],scheduleRevision,detached:{items:[{noteId,teamId,updatedAt}],totalCount,truncated}}` in current participant order. At most six current participant notes; detached summaries contain at most 24 entries ordered by updatedAt descending/ID, with accurate total/truncation metadata. They contain no detached text; authorized known team IDs may still use `strategy.getNote`. No new history browser is implied. No shared scouting notes are imported automatically. Strong ETag depends on note and schedule revisions. Test alliance switch, empty text versus absent resource and no own-canonical-tag recursion.

### strategy.getNote

**Route:** `GET /v2/app/strategy/plans/{planId}/notes/{teamId}`

Returns canonical `200 PlanNote` and ETag. The note is keyed by stable team identity, not station number; a replaced participant's text remains marked detached. An unrelated team without current/historical pla membership is `404`. Test canonical tag matches parent embedded tag, no cross-plan note reads and stable empty-note representation.

### strategy.saveNote

**Route:** `PUT /v2/app/strategy/plans/{planId}/notes/{teamId}`

Body `{text,scheduleRevision}`; current workspace admin with `strategy:write`, note If-Match, Idempotency-Key. Return `200 PlanNote`. Plain text preserves line breaks; empty text clears the note but does not delete its identity. Validate 4,000-character limit, current participant/schedule agreement and the caller's required current-schedule acknowledgement atomically. `409 schedule_changed|participant_detached|schedule_acknowledgement_required`, `422 invalid_text`, `412 revision_conflict`. Save independently from other participant notes; debounce at least one second and immediately persist local draft. Test two users editing different notes, same-note conflict, Unicode length and no text in telemetry.

### strategy.acknowledgeSchedule

**Route:** `POST /v2/app/strategy/plans/{planId}/schedule-acknowledgements`

**Proposed supporting interaction:** body `{scheduleRevision}`; current workspace admin with `strategy:write`, online auth and Idempotency-Key. Members can read the schedule-change notice and current plan without acknowledging it; their acknowledgement request is denied. The existing page's schedule-change notice requires explicit acknowledgement before further edits under changed participants. Return `200 {planId,scheduleRevision,acknowledged:true}`. Check against current authoritative schedule; `409 schedule_changed` if another update occurred. This records acknowledgement for the caller/plan revision; it does not move detached text onto a new team or rewrite drawings. No separate page and no generic plan-update surface are introduced. On plan creation the original participant revision needs no extra acknowledgement; a later material participant/build change requires one per editing caller. Test wrong revision, bypass attempts, participant replacement and unchanged note/board content.

## Saved plans and read-only analytical tools

All four operations require current active workspace and strategy:read (Member or Admin). No-team access remains gated pending a separate public-only projection policy. GET does not create a plan or modify a workspace resource; hypothetical team selection is a read-derived input, not an editor mutation. Source rules resolve against authorized data and fixed event/season context using conventions. A selected participant must belong to the event roster and resolve a stable robot build; no team duplicates. Distinguish official and hypothetical participant identities: for selected event participant use canonical ParticipantRef and stable slot key; do not synthesize an official match ID. MatchPrediction is the shared numerical projection for hypothetical and scheduled inputs; hypothetical rankScenarios are empty, and participant predictions map to selected participantId, not position. Historical model formulas need review; use versioned fixed metrics, not MDEF. Requests may initiate a bounded internal materialization job on miss (not a user/shared-resource mutation); dedupe by normalized authorized input snapshot, enforce rate/CPU/queue caps, recheck authorization at publication/read. Return status pending and retryAfterSeconds (bounded 2–30) rather than blocking. No stale payload from a different input composition. Keep snapshot revision, model version, computation time, visibility revision and source scope attached; no fabricated values, no synchronous upstream sports API.

### strategy.plans.list

- Method/path: GET `/v2/app/strategy/plans`.
- Query eventId optional, defaults current event; q? <=80 match label, cursor/limit max 50. If no event, return empty with null event, not all private plans.
- Success: 200 {event:EventRef|null,items:[{planId,matchId,matchLabel,participants:{red:ParticipantRef[],blue:ParticipantRef[]},ownAlliance:"red"|"blue"|null,updatedAt}],nextCursor}. Sort canonical match order then planId, no private quick boards, no notes/vector payload. Same-workspace plans visible to members, admin all workspace plans.
- Errors: common 404/403/cursor; no creation. Cache plan/schedule revision plus current capabilities. Acceptance STR-015: empty, pagination, duplicates, member no side effects and hidden foreign plans.

### strategy.tools.predictMatch

- Method/path: GET `/v2/app/strategy/tools/match-prediction`.
- Query required eventId; optional red1,red2,red3,blue1,blue2,blue3 (event participant IDs), at least one nonempty slot; optional repeated sourceWorkspaceIds per conventions; model training/event rules fixed by season and declared input policy. Reject unknown slots/duplicate team or participant across both sides with 422 invalid_selection; 422 participant_not_in_event for invalid roster selection. Missing slots are omitted, never encoded as a fake ID.
- Success: 200 {eventId,season,slots:[{slot:"R1"|"R2"|"R3"|"B1"|"B2"|"B3",participant:ParticipantRef|null}],selectionComplete:boolean,prediction:MatchPrediction,scope:{sourceWorkspaceIds:string[],visibilityRevision},retryAfterSeconds:number|null}. Exactly six ordered slots. If partial, null score/outcome and explicit insufficient_data, optional independently valid per-participant predictions; full supported model may be available/stale/pending/insufficient_data/unsupported. No official rank scenarios. When full outcome available, redWin+blueWin+tie=1 within shared tolerance.
- Errors common source/authorization, 422 invalid_selection/participant_not_in_event, 429 rate_limited, 503 prediction_unavailable for infrastructure failure. Cache ordered slot identity (canonicalize only where model is provably slot-invariant), event/season/build/authorized scope, model and dependency versions. Acceptance STR-016–018: partial, duplicates, model parity, late stale response, correction, tie, zero/null, cross-scope denial.

### strategy.tools.allianceView

- Method/path: GET `/v2/app/strategy/tools/alliance-view`.
- Query required eventId; optional team1/team2/team3 event participant IDs, at least one; optional repeated sourceWorkspaceIds. Same eligibility/duplicate constraints; no opponents.
- Success: 200 {eventId,season,slots:[{slot:1|2|3,participant:ParticipantRef|null}],status:"available"|"stale"|"pending"|"insufficient_data"|"unsupported",modelVersion:string|null,inputRevision:string|null,computedAt:string|null,scope:{sourceWorkspaceIds:string[],visibilityRevision},groups:[{metricId,label,unit,precision,kind:"historical"|"predicted",items:[{slot:1|2|3,participantId:string|null,value:number|null,sampleCount:number|null,role:string|null}],aggregate:number|null,aggregateKind:string|null}],retryAfterSeconds:number|null}. Exactly three ordered items per metric; absent selection null; explicit valid zero remains zero. Role/metric descriptor from reviewed season registry. Only approved aggregate; no opponent win probability, no unbounded paths.
- Errors same as predictor. Cache same snapshot/roster/build/metric/model/source revision. Acceptance STR-019–020: missing/partial inputs, unit semantics, role unavailable not immobile, metric version, shared authorized source policy, no workspace writes.

### strategy.tools.predictedRankings

- Method/path: GET `/v2/app/strategy/tools/predicted-rankings`.
- Query required eventId; mode=rankings|rps|record (default rankings), q? <=80 team number/name, common cursor/limit max 50, optional repeated sourceWorkspaceIds. Rank entire eligible event before applying search/pagination. Fixed qualification schedule and season definition.
- Success: 200 {eventId,season,status:"available"|"stale"|"pending"|"insufficient_data"|"unsupported"|"final",modelVersion:string|null,inputRevision:string|null,computedAt:string|null,rankingDefinitionVersion:string|null,assumptions:string[],scope:{sourceWorkspaceIds:string[],visibilityRevision},items:[{participantId,team:TeamRef,officialRank:number|null,playedQualifications:number,remainingQualifications:number,projectedRank:number|null,expectedFinalRankingPoints:number|null,expectedFinalRecord:null|{wins:number,losses:number,ties:number},expectedWinFraction:number|null}],nextCursor,retryAfterSeconds:number|null}. Expected record may be fractional and labeled as expectation; sum consistent with eligible modeled matches. Projected rank is reviewed model-defined point estimate with explicit tiebreakers/assumptions, not official rank. Final status returns official rank and actual facts through explicitly labeled official view (projectedRank/expected fields null); UI links existing official rankings rather than present false forecast. Pending/unsupported may return official context only, never placeholder forecast. No extrapolation of missing season rules.
- Errors 422 incompatible_filter and common scope/cursor/dependency limits; prediction unavailability is a status when model/data not supported. Cache full forecast snapshot by event schedule/result/ranking revision, eligible participants/builds, source scope and model/ranking definitions; filter/order/paginate immutable build, cursor expiry requires reload. Acceptance STR-021–022: completed results retained, future matches only forecast, RP/tiebreakers, partial inputs, no duplicate/incomplete participants, deterministic pagination, revision invalidation and no inaccessible observations.

## Consistency and retention

Board/notes use independent revisions; the plan overview uses aggregate revision metadata to refresh previews/counts. An idempotent schedule-reconciliation job updates participant references, marks replaced notes detached, creates empty note shells for new participants and raises the acknowledgement requirement. GETs never create these records. Until reconciliation reaches the current authoritative revision, return `409 plan_schedule_refreshing` for writes and explicit pending state for affected reads. Do not delete or reassociate prior user text/drawings. Worker-computed predictions and thumbnails cannot mutate user content. Same-workspace editing uses optimistic concurrency, not last-writer-wins clocks. All resource IDs are opaque and queries are workspace-constrained before storage/cache lookup. Retained audit records exclude complete drawing/text payloads unless a specifically approved encrypted revision-history feature requires them; no such history UI is designed in this phase.


## Authorization acceptance

For every plan/quick-board creation, board save, note save, and schedule acknowledgement, send an otherwise valid member request and prove denial with no domain revision, vector/note content, job, or audit mutation outcome changed. Include formerly creator-owned resources and a retry whose idempotency receipt predates demotion. Member plan/board/note reads and alliance/scenario navigation remain available; they issue no hidden writes, no empty-note save, and no automatic plan initialization. Exercise demotion during a stroke, note autosave, and offline replay; persisted local drafts become blocked and must not silently resume after later promotion. Purge private quick-board content when member access is reconciled, while retaining only permitted read-only plan caches under their lease. Admin access to another creator's same-workspace server resource must succeed; cross-workspace access must remain denied. Device-only drafts are not automatically exposed to other admins.
