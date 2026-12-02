# Strategy, plan notes and whiteboards API

Supporting resource contracts for [current Strategy pages](../pages/strategy.md). Inherit [API conventions](conventions.md). No custom predictor, alliance-builder, full plan-browser, AI authoring or live-collaboration endpoint is included. A read never creates a plan or board.

## Shared schemas

`Plan` contains `planId`, `workspaceId`, `matchId`, `eventId`, `season`, `participants:{red:Array<{station:number,participant:ParticipantRef}>,blue:Array<{station:number,participant:ParticipantRef}>}`, `scheduleRevision`, `createdScheduleRevision`, `phaseCatalogVersion`, `phases:[{phaseId,label,order,fieldAssetId}]`, `createdBy`, `createdAt`, `updatedAt`, `revision` and effective `capabilities`. `ParticipantRef` is the canonical [Events](events.md) model, including participant ID, team and robot build; prediction rows join by participant ID, never array index. Strategy overview adds the shared `MatchPrediction` from [Matches](matches-and-reports.md), with its own model/input revision and unavailable states. Prediction fields never become editable plan data.

`Board` contains `boardId`, `planId|null`, `phaseId|null`, `ownerUserId`, `visibility:"workspace"|"private"`, `season`, `fieldAssetId`, `fieldAssetVersion`, `coordinateVersion`, `objects`, `revision`, `updatedAt`. A plan board inherits workspace visibility; a quick board is creator-private. Objects are ordered discriminated records:

```ts
type BoardObject =
  | { id: string; kind: 'stroke'; color: 'neutral' | 'red' | 'yellow' | 'green' | 'blue';
      width: number; points: Array<{ x: number; y: number; pressure?: number }> }
  | { id: string; kind: 'robot'; teamId: string; x: number; y: number; rotation: number };
```

Coordinates and optional pressure are finite `[0,1]`; rotation is degrees normalized `[0,360)`. Width is normalized to field width, proposed range `0.001–0.03`. At most 2,000 objects, 5,000 points per stroke and 50,000 total points, subject to the stricter 1 MiB serialized request cap. Object IDs are stable and unique; robot team IDs must be eligible participants for a plan board. Do not accept arbitrary SVG, HTML, scripts, URLs or executable drawing commands. The eraser changes/removes objects; it is not a perpetual unbounded deletion trail in the saved payload.

`PlanNote` is `{noteId,planId,teamId,text,revision,updatedAt,updatedBy,participantStatus:"current"|"detached"}`; text is plain Unicode, 0–4,000 characters. A canonical note/board does not include its own ETag in its payload. Lists may embed child validators alongside child summaries. No wire field contains local undo stacks, queued operations or device-only save state.

All plan reads require `strategy:read` and active workspace access; writes require `strategy:write` (default permitted analysts/leads within the workspace). Quick boards are only accessible by their creator, including against a lead account. Source-dependent predictions additionally enforce analytical source visibility. Plan/board/note creates and ordinary content saves are queueable subject to current server reauthorization; no privilege or destructive operation is queued.

### strategy.home

**Route:** `GET /v2/app/strategy/home`

Query optional `eventId`, otherwise saved current event. Returns `200 {event,ownTeam,nextMatch|null,recentPlans:[{planId,matchId,label,updatedAt}],recentQuickBoardId|null,toolAvailability}`. Limit recent plans to 12 with `hasMore` for future design context; do not add an undesigned browse route. Tool availability marks unsupported destinations unavailable. The next match derives from official schedule/status, not the latest plan or client clock alone. Strong private ETag depends on schedule, own-team context, plan list and capabilities. Test no next match, no event, corrected schedule and read-without-creation.

### strategy.createPlan

**Route:** `POST /v2/app/strategy/plans`

Body `{matchId}`; active workspace, strategy write capability, Idempotency-Key. Create one plan per `(workspaceId,matchId)`, including valid season phase board shells and participant note shells in one transaction or a resumable idempotent initialization. Return `201 Plan` with Location for a new plan, or `200 Plan` for the already existing same-workspace plan; do not duplicate it under a new key. Derive event/season/participants server-side. `404` inaccessible match, `409 unsupported_season` if no valid field/phase configuration. Test two-device concurrent creation, partial initialization recovery and no caller-supplied ownership.

### strategy.getPlan

**Route:** `GET /v2/app/strategy/plans/{planId}`

Query optional repeated `sourceWorkspaceIds` (maximum 50), exactly as `matches.detail`; match identity fixes event/season and the reviewed model fixes its training/input-event policy. No independent event filter is accepted. Returns `200 {plan:Plan,prediction:MatchPrediction,scope:{sourceWorkspaceIds:string[],visibilityRevision:string},scheduleChange:null|{previousRevision,currentRevision,detachedTeamIds,acknowledgedByCaller:boolean}}`. Prediction and plan revisions stay distinct. Private ETag represents the whole projection and caller acknowledgement; it is not used to update a board or note. If prediction is unavailable, plan content still renders. Test same prediction values/revision as Match detail under identical source scope, red/blue participant identity, schedule changes and source redaction.

### strategy.boards

**Route:** `GET /v2/app/strategy/plans/{planId}/boards`

Returns `{items:[{boardId,phaseId,label,order,fieldAssetId,previewMediaId|null,revision,resourceEtag,updatedAt}],phaseCatalogVersion}`; bounded by the season's phase list, at most 16. The preview can lag the vector state and includes its own revision when present. Missing preview never means an empty board. Cache privately by plan/board revisions; not a paginated generic media collection. Test stable phase ordering, board-level tag correctness and preview/version mismatch fallback.

### strategy.getBoard

**Route:** `GET /v2/app/strategy/boards/{boardId}`

Returns canonical `200 Board`/`304` and its stable strong ETag. Validate plan/workspace or quick-board ownership. Resolve field metadata through a trusted versioned asset catalog; signed asset links use the media contract. Maximum response 1 MiB for vector content plus bounded metadata; definitions over the limit cannot have been accepted. Test cross-user quick-board access, cache refill tag stability and all coordinate/orientation fixtures.

### strategy.saveBoard

**Route:** `PUT /v2/app/strategy/boards/{boardId}`

Body `{fieldAssetVersion,coordinateVersion,objects,scheduleRevision?}`; `scheduleRevision` is required for a plan board and forbidden for a standalone quick board. Strategy writer or quick-board owner, board If-Match, Idempotency-Key. Return `200 Board` with new revision/ETag and parent data revision. For plan boards, atomically verify the current schedule revision and the caller's required acknowledgement before accepting any edit. Validate the entire document before an atomic replacement. Enqueue preview generation after commit; drawing save does not wait for image rendering. `422 invalid_board`, `413 payload_too_large`, `409 field_version_changed|schedule_changed|schedule_acknowledgement_required`, `412 revision_conflict`.

Coalesce local changes and save at most once per second while actively editing; flush local state immediately at gesture completion. Do not send an entire board for every point. Preserve local undo/redo independently. Test erase, undo-to-earlier-content as a new revision, two-device conflict, replay after timeout, oversized input and worker-preview failure without losing vectors.

### strategy.createQuickBoard

**Route:** `POST /v2/app/strategy/quick-boards`

Body `{season,fieldAssetVersion?}`; authenticated member with strategy access and Idempotency-Key. Return `201 Board` with `planId:null`, `phaseId:null`, private visibility and empty objects. Use the season's trusted default field asset when omitted. Quick Whiteboard resumes `recentQuickBoardId` when available; it creates only when no recoverable board exists or a later designed explicit-new action requests it. Offline creation remains a local draft until this endpoint succeeds. Test no accidental creation on GET/home refresh, private ownership and missing season assets.

### strategy.notes

**Route:** `GET /v2/app/strategy/plans/{planId}/notes`

Query `alliance:red|blue` required. Return `{items:[PlanNote & {resourceEtag}],scheduleRevision,detached:{items:[{noteId,teamId,updatedAt}],totalCount,truncated}}` in current participant order. At most six current participant notes; detached summaries contain at most 24 entries ordered by updatedAt descending/ID, with accurate total/truncation metadata. They contain no detached text; authorized known team IDs may still use `strategy.getNote`. No new history browser is implied. No shared scouting notes are imported automatically. Strong ETag depends on note and schedule revisions. Test alliance switch, empty text versus absent resource and no own-canonical-tag recursion.

### strategy.getNote

**Route:** `GET /v2/app/strategy/plans/{planId}/notes/{teamId}`

Returns canonical `200 PlanNote` and ETag. The note is keyed by stable team identity, not station number; a replaced participant's text remains marked detached. An unrelated team without current/historical plan membership is `404`. Test canonical tag matches parent embedded tag, no cross-plan note reads and stable empty-note representation.

### strategy.saveNote

**Route:** `PUT /v2/app/strategy/plans/{planId}/notes/{teamId}`

Body `{text,scheduleRevision}`; current strategy writer, note If-Match, Idempotency-Key. Return `200 PlanNote`. Plain text preserves line breaks; empty text clears the note but does not delete its identity. Validate 4,000-character limit, current participant/schedule agreement and the caller's required current-schedule acknowledgement atomically. `409 schedule_changed|participant_detached|schedule_acknowledgement_required`, `422 invalid_text`, `412 revision_conflict`. Save independently from other participant notes; debounce at least one second and immediately persist local draft. Test two users editing different notes, same-note conflict, Unicode length and no text in telemetry.

### strategy.acknowledgeSchedule

**Route:** `POST /v2/app/strategy/plans/{planId}/schedule-acknowledgements`

**Proposed supporting interaction:** body `{scheduleRevision}`; strategy writer, online auth and Idempotency-Key. The existing page's schedule-change notice requires explicit acknowledgement before further edits under changed participants. Return `200 {planId,scheduleRevision,acknowledged:true}`. Check against current authoritative schedule; `409 schedule_changed` if another update occurred. This records acknowledgement for the caller/plan revision; it does not move detached text onto a new team or rewrite drawings. No separate page and no generic plan-update surface are introduced. On plan creation the original participant revision needs no extra acknowledgement; a later material participant/build change requires one per editing caller. Test wrong revision, bypass attempts, participant replacement and unchanged note/board content.

## Consistency and retention

Board/notes use independent revisions; the plan overview uses aggregate revision metadata to refresh previews/counts. An idempotent schedule-reconciliation job updates participant references, marks replaced notes detached, creates empty note shells for new participants and raises the acknowledgement requirement. GETs never create these records. Until reconciliation reaches the current authoritative revision, return `409 plan_schedule_refreshing` for writes and explicit pending state for affected reads. Do not delete or reassociate prior user text/drawings. Worker-computed predictions and thumbnails cannot mutate user content. Same-workspace editing uses optimistic concurrency, not last-writer-wins clocks. All resource IDs are opaque and queries are workspace-constrained before storage/cache lookup. Retained audit records exclude complete drawing/text payloads unless a specifically approved encrypted revision-history feature requires them; no such history UI is designed in this phase.
