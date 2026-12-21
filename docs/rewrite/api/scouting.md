# Scouting management API

Base /v2/app/scouting. [Page specification](../pages/scouting.md), [conventions](conventions.md), [Forms](forms.md) and [Reports](matches-and-reports.md) apply. Seven operations support Schedule, Scouters, Responses and reused shift manager. They neither ingest scouting data nor change Collection code or authentication.

## Shared scope and model

Require active workspace membership and scouting:read for owned operational reads; current Admin plus scouting:manage for assignment editor preview/save. Derive workspace from verified app session; scope event by authorized competition catalog. Management reports are only the caller workspace's accepted nontraining observations, regardless of personal source-rule selection. No arbitrary sourceWorkspaceIds or eventIds input: path eventId fixes context, and an explicit foreign source is invalid. Analytics source rules remain unchanged. Return 404 for unknown/foreign resources, 403 for a visible resource's forbidden mutation. No-team accounts denied. All lists use bounded private DTOs with stable cursors, dependency revisions, ETags where specified, and auth before cache/receipt.

Reuse canonical TeamRef, ParticipantRef, MatchSummary, report IDs and report attribution from Events/Reports. Legacy Scouter UUIDs remain stable through an explicit mapping. Do not equate scouterId with userId. Safe roster item: {scouterId,displayName,eligible,archived}; no credentials, email or membership secrets. Archived scouters stay in historical summaries but are ineligible for new assignments. A coverage slot is {station,participant:ParticipantRef|null,assignments:[{scouterId,displayName,state}],reportCount,coveredByAny,completedAssignmentCount,state}; assignment state = pending|complete|missed|unknown|locked, coverage state = unassigned|pending|partial|complete|missed|unknown. Distinguish completed from covered; count only distinct scouter-target assignments for completion, never duplicate reports. Completion may occur before a match is final; missed requires authoritative finalization plus a reviewed grace duration and no accepted matching submission. Proposed grace 10 minutes, configurable season/event policy subject to DEC-020; absent trustworthy finalization means unknown, not missed. Late reports reconcile. Unknown/canceled matches cannot fabricate missing work. Use a revisioned projection/checkpoint asOf time, with timed worker refresh when grace expires, not a wall-clock value embedded in every response.

Shared Shift schema follows Forms team_match six station slot arrays. Shift includes stable shiftId, optional label, competitionLevel, fromMatchId/toMatchId, slots. At most 100 shifts; 0–8 eligible unique scouters/slot, nonoverlapping inclusive canonical ranges, one scouter per simultaneous slot. No artificial Form row. Canonical shift plan is {eventId,scheduleRevision,revision,items:Shift[],nextCursor:null}; ETag excludes report counts/clock and other volatile projections. Protected completed/locked historical assignment edges have stable identity; changing future assignments never deletes reports. Legacy start/end ordinal and team1–team6 slots must map using actual legacy schedule ordering and tested station mapping, not assumed numeric order. One authoritative schedule writer; preserve legacy readers via compatible transaction/projection during coexistence, disable v2 writes if parity cannot be proven. A member can read but not create/reorder/preview/save. No schedule write in the offline outbox.

### scouting.coverage

- Method/path: GET `/v2/app/scouting/{eventId}/coverage`.
- Consumer: Schedule tab; auth scouting:read. Query optional competitionLevel=quals|elims|finals and shiftId; common cursor/limit (max 50 match rows, groups may continue).
- Success: 200 {eventId, scheduleRevision, shiftRevision, reportRevision, asOf, gracePolicyVersion, summary:{eligibleTargets,assignedTargets,coveredTargets,assignmentCount,completedAssignments,missedAssignments,unknownAssignments}, groups:[{shiftId:string|null,label,matches:[{matchId,label,status,slots:CoverageSlot[]}]}],nextCursor}. Null shift group represents unassigned intervals; include six ordered slots with null unknown participants. Counts are whole selected event/level scope, not a page; filters and continuation clearly scoped.
- Errors: 422 incompatible_filter; common auth/cursor errors, 503 coverage_unavailable for invalid projection; empty event is 200 with no rows.
- Consistency: cache by workspace/event/level, roster/schedule/shift/report/projection policy revision; asOf stable for snapshot. Reconcile when new reports arrive or grace deadlines pass. No source widening.
- Acceptance: SCOUT-002–004, unknown slots, absent finalization, partial coverage, same scouter duplicates, late report, stable cursor, member/foreign workspace.

### scouting.scouters

- Method/path: GET `/v2/app/scouting/{eventId}/scouters`.
- Auth scouting:read; query q (trimmed <=120), cursor/limit; current event own roster plus archived scouters with event work. No global directory.
- Success: 200 {items:[{scouterId,displayName,archived,reportCount,assignedCount,completedCount,missedCount:number|null,unknownCount}],asOf,coverageRevision,nextCursor}. Sort normalized displayName then ID; count accepted distinct report IDs for event and distinct assignment edges. Null missed if required finalization/history unavailable.
- Errors: common validation/auth/cursor; 503 coverage_unavailable; no hidden contacts. Cache same coverage snapshot and roster revision; search does not alter population denominators.
- Acceptance: SCOUT-004/008; no assignment vs unknown, late submission, archived scouter, name collisions and independent identity.

### scouting.responses

- Method/path: GET `/v2/app/scouting/{eventId}/responses`.
- Auth scouting:read; query q <=120 (match label/team number/scouter display name), matchId?, teamId?, scouterId?, station? (R1–R3/B1–B3), flaggedByMe? boolean, cursor/limit. Validate all filters against event/workspace. Search no notes.
- Success: 200 {items:[{reportId,matchId,matchLabel,participantId,team:TeamRef,station:string|null,scouter:{scouterId,displayName},receivedAt:string|null,capturedAt:string|null,captureRevision,reportSchemaVersion,isFlaggedByMe}],reportRevision,nextCursor}. Descending known receivedAt then reportId, unknown receivedAt last with stable ID. Page original reports; do not return note/answer bodies. Each report ID links existing reports.detail and reports.timeline; ensure these authorize this explicit own-workspace operational entry independently from analytical preference filters, while preserving report visibility and current membership.
- Errors: 422 incompatible_filter, common cursor/auth errors. 200 empty; unknown timestamp nullable.
- Consistency: cache by own workspace/event/report/scouter/flag revision and normalized filters, user-specific flags. Recheck report permission for detail; keep source attribution independent of later membership transfer.
- Acceptance: SCOUT-009/010; equal/unknown timestamps, old scouter, search redaction, filters, denied detail and correct flag.

### scouting.assignees

- Method/path: GET `/v2/app/scouting/{eventId}/assignees`.
- Auth scouting:read; query q <=120, cursor/limit. Return 200 {items:Scouter[],nextCursor} in display-name/ID order, limited to eligible roster in active workspace. No contact or auth IDs.
- Errors: common scope/filter/cursor; 404 hidden event. Cache roster/eligibility revision.
- Acceptance: revoked/archived disappears from picker; saving old IDs still rejected.

### scouting.shifts.get

- Method/path: GET `/v2/app/scouting/{eventId}/shifts`.
- Auth scouting:read; no query/body. Return 200 canonical whole bounded ShiftPlan with strong stable ETag (304 after current auth); report arrival alone does not change canonical validator. Include empty plan and valid revision if none exists.
- Errors: common scope, 503 schedule_unavailable if legacy mapping unresolved. Cache plan and schedule revision.
- Acceptance: SCOUT-005/006, legacy station/ordinal mapping, empty plan, unchanged ETag through report arrival/refill.

### scouting.shifts.preview

- Method/path: POST `/v2/app/scouting/{eventId}/shifts/preview`.
- Auth Admin scouting:manage; online read-only editor preview, no domain persistence. Body {scheduleRevision,baseRevision,shifts:Shift[],eligibleScouterIds?:string[]} bounded same as save, explicit eligible roster subset if supplied. Use deterministic shared allocation logic respecting existing occupied slots/locked edges; return 200 {scheduleRevision,baseRevision,proposedShifts:Shift[],unassignedCount,warnings:string[]} with stable order. No hidden save/creation, no idempotency key needed for pure preview.
- Errors: 409 schedule_changed|revision_conflict, 422 invalid_range|overlapping_range|ineligible_scouter|simultaneous_assignment, 403 member denied; common rate limit.
- Acceptance: deterministic tie-breaks, insufficient scouts, protected history, member denial, preview not persisted, stale revision.

### scouting.shifts.replace

- Method/path: PUT `/v2/app/scouting/{eventId}/shifts`.
- Auth Admin scouting:manage, current online session; body {scheduleRevision,shifts:Shift[]} entire desired plan. Idempotency-Key and If-Match from shifts.get required. No role, workspace, arbitrary report content or caller clock in body.
- Success: 200 canonical ShiftPlan and new ETag; transaction preserves legacy-compatible mapping/reads, updates future edges and revision/outbox; no-op same normalized plan may retain revision. Publish accepted revision before client sees success. Return safe structured conflict/field errors.
- Errors: 409 schedule_changed|protected_assignment|legacy_schedule_unavailable; 412 revision_conflict; 422 invalid_range|overlapping_range|simultaneous_assignment|ineligible_scouter; 403 permission_denied; 503 dependency failure. Recheck role on idempotent replay.
- Consistency: single transaction under workspace/event lock, schedule revision and protected historical edges checked in transaction; do not report saved while compatibility projection is inconsistent. Revalidate old callers in integration fixture. Invalidate coverage, roster summaries, current schedule read model; no report/Collection content mutation. Local draft can be preserved but never auto-replayed.
- Acceptance: SCOUT-005–007/011; concurrent changes, late response retry, demotion, legacy consumer parity and no cross-source writes.

### scouting.alliance.get

`GET /v2/app/scouting/{eventId}/alliance` returns a scouting lead's own listing, current alliance, event discovery, relevant pending invitations or requests, read-only partner shifts, and submitted match coverage. A verified registered team must appear on the official tournament roster. Eligible leads at that event can see existing alliances and teams that have opted into discovery; a team’s listing note is shared only when it opts in or to alliance partners. Team contact text is private to active alliance members. Partner shifts include display names, not scouter identities, roster details or editable IDs.

Coverage is grouped by the standard tournament match ordinal and station. Each station lists distinct current member teams with a received non-training report. This endpoint does not grant report access or change normal source selection, attribution or ownership.

### scouting.alliance.update

`POST /v2/app/scouting/{eventId}/alliance` accepts create, leave, availability, invite, request, accept and decline commands. Existing alliance members can invite other event teams and accept incoming requests. Only the invited team can accept its invitation. A team may belong to at most one scouting alliance per tournament; joining clears its other pending invitations and requests at that event. Leaving immediately ends partner access but changes no report or owned shift. The last member leaving closes the alliance. Writes are idempotent, and replay returns the current authorized view, not the original snapshot.

The legacy Dashboard compatibility routes are GET/POST `/v1/manager/scoutingalliance?tournamentKey=...` using a verified scouting lead JWT and the same data envelope. Pass an `Idempotency-Key` to safely retry a legacy mutation.
