# Forms API

Status: proposed contracts for the [designed mobile Forms pages](../pages/forms.md) and their existing Team Lookup adapters. Base URL: `https://api.lovat.app/v2/app/forms`. These routes manage definitions, assignments, response inspection, and lifecycle; they do not implement Collection, a response-capture screen, imports, MDEF, or Analysis Studio.

The [API conventions](conventions.md) are normative: bearer/session authentication, session-derived workspace, opaque IDs, JSON envelopes, stable `generatedAt`, `X-Request-Id`, problem documents, limits, pagination, idempotency, and conditional requests. Each operation below supplies its additional contract. Limits below are proposed engineering constraints, not values inferred from fixture text.

## Shared authorization, consistency, and caching

**R** means `forms:read` and an authorized owned form or explicitly shared definition/response source; admins and members receive this capability. **M** means the current role is `admin`, `forms:manage` is granted, and the active workspace owns the form. **C** means the current role is `admin`, `responses:manage` is granted, and the active workspace owns the response. Admin access covers every form/response owned by that workspace, regardless of the creating user. Source-sharing grants never permit changing another workspace's responses. Assignment/scouter reads additionally require the form to belong to the active workspace. All three policies hide foreign private resource existence with `404 resource_not_found`; a known readable form with a disallowed action returns `403 permission_denied`.

Members may read definitions, metadata/intake status, current and historical definition versions, coverage, assignment/shift summaries, templates, and authorized active responses. Members never receive M or C, including on a form they created while previously an admin. They cannot create, duplicate, change metadata/intake, save definitions, publish templates, generate assignment proposals, save assignments/shifts, correct/void responses, or delete forms. Response audit history and voided-response access remain admin-only. A member's authorized `forms.exports.create` is a bounded read-derived job over data they can already read; it grants no shared-resource mutation rights and cannot include voided records. UI hiding does not replace these server checks.

Unless overridden, every GET supports `If-None-Match`, strong ETag, `Cache-Control: private, no-cache`, and authorization before `304`. Every mutation requires `Idempotency-Key`, returns `Cache-Control: no-store`, and uses a transaction for domain changes, audit, revision, and outbox. Existing-resource changes also require the canonical resource's `If-Match`; normal failures include `428 precondition_required`, `412 revision_conflict`, and `409 idempotency_mismatch`. No operation trusts client-supplied ownership. Safe preview POSTs are explicitly exempt from mutation receipts.

`GET /{formId}` is the canonical editable **Form** resource. Its representation excludes live response counts so arriving submissions do not invalidate an admin's definition-edit precondition. Library summaries carry those counts separately. Form metadata/version mutations return the same canonical Form representation and its new ETag. Assignment plans, shift plans, and individual responses have separate canonical GETs and validators. A filtered list's ETag cannot authorize an edit.

All operations require baseline authorization, schema, boundary, and cache tests from the conventions. Every mutation additionally tests rollback, stale preconditions, identical concurrent retries, different-payload key reuse, and durable invalidation. The `T-FRM-*` references below add the behavior-specific evidence. For every M/C operation, test a current member with an otherwise valid body, current ETag, and former creator identity: return `403 permission_denied` before any domain mutation or derived job is enqueued. Read tests prove that members can still inspect permitted forms and that a second workspace admin can manage a form created by another admin. Permission checks precede cache hits and idempotency-receipt delivery.

Client offline queueing is allowed for `forms.create`, `forms.versions.create`, `forms.assignments.replace`, and `forms.shifts.replace` after an admin's explicit Create/Save. This does not relax server authentication or preconditions: reconnect restores authorization and sends the original idempotent command. New forms use local temporary identities until create succeeds; dependent saves wait for the permanent form ID and initial canonical ETag. Existing forms retain their original base ETag. Commands to create an absent form do not fabricate a server revision. Metadata text can remain a durable draft until online autosave resumes with revision validation; intake toggles must never be coalesced into that draft. Deletion, template publication/sharing, response correction/void and other online-only actions do not enter this queue. A role change to member blocks pending commands and autosave; cached read access does not preserve write authorization. Replaying a previously authorized command, including a receipt retry, must fail current authorization without creating a new revision. Re-promotion requires explicit review before a blocked draft can be resubmitted. See [offline synchronization](../architecture/offline-and-sync.md).

## Domain schemas

`TargetKind = team | team_match | alliance_match`.

| Type | Exact fields and constraints |
| --- | --- |
| `Form` | `formId`, `workspaceId`, `name` (trimmed 1–80 Unicode code points), `description` (0–280 code points), `targetKind`, `currentVersionId: ID\|null`, `acceptResponses: boolean`, `revision: ID`, `createdAt`, `updatedAt`, `capabilities: string[]`. Target and owner are immutable. `currentVersionId=null` implies `acceptResponses=false`. |
| `FormSummary` | Form identity/name/description/target, `currentVersionId`, `acceptResponses`, `updatedAt`, public display identity for owner, `responseCount` (nonvoid submissions visible in scope), `questionCount`, and canonical `resourceEtag`. Counts are integers, never copied from a client. |
| `FormVersion` | `versionId`, `formId`, `sequence` (positive integer), `definitionSchemaVersion: 1`, `nameSnapshot`, `descriptionSnapshot`, `targetKind`, ordered `questions`, `createdAt`, and permitted creator display identity. Immutable after commit. |
| `Template` | `templateId`, `templateVersionId`, `name`, `description`, `targetKind`, public `creatorTeam:{teamId,teamNumber,name}`, ordered questions, `publishedAt`. It contains no responses, assignments, private account IDs, or private example media. |
| `Scouter` | `scouterId`, permitted `displayName`, optional `avatarMediaId`, `eligible:boolean`. A scouter identity need not equal an Auth0 account ID; no email is exposed. |

IDs follow the common opaque-ID schema. Clients may allocate new question/option/shift IDs from the approved random-ID generator; the server checks uniqueness and ownership. IDs are not labels. Rename/reorder retains an ID; changing question type requires a new question ID. Removed IDs are retired and may appear in historical versions, never reused for a different meaning. Template/duplicate copies allocate independent form/question/option IDs and retain internal origin mappings, without copying answers.

Published definitions require 1–100 questions and at most 512 KiB uncompressed definition JSON. A question title is trimmed 1–120 code points. Descriptions/hints are plain text up to 280 code points. The request decoder rejects unknown fields and duplicate IDs. The first valid Save activates version 1 with intake still off; later saves activate a new immutable version without changing `acceptResponses`. Metadata changes alone do not make a definition version. Version snapshots retain the metadata visible when committed.

## Question and answer schemas

All questions have `{questionId,kind,title,required}` plus the fields below. No conditional logic, hidden compute field, custom script, or sixth question type is accepted.

| `kind` | Definition fields | Answer payload for that question |
| --- | --- | --- |
| `rating` | `minimum`, `maximum`: integers in −1000…1000, `minimum < maximum`, range width ≤100; `minimumHint`, `maximumHint`: strings defaulting to empty. | `{kind:"rating", value:integer}` within the captured version's inclusive range. Zero is valid when the scale includes it. |
| `short_text` | `hint:string`, default empty. | `{kind:"short_text", value:string}` up to 10,000 code points. Preserve Unicode and line breaks; required values must contain non-whitespace text. |
| `photo` | `maximumPhotos:integer` from 1–10. | `{kind:"photo", mediaIds:ID[]}` unique, at most the configured maximum. Media IDs must be authorized attachments; bytes/URLs are not answers. |
| `single_select` | `options:Option[]`, 2–50 ordered options. | `{kind:"single_select", optionId:ID}` belonging to the captured question version. |
| `multi_select` | Same options; `minimumSelections:integer` from 0–option count; `maximumSelections:integer` from 1–option count; minimum ≤maximum. | `{kind:"multi_select", optionIds:ID[]}` unique, within captured bounds; order is canonical definition order. |

`Option={optionId,label,description}`; trimmed label is 1–120 code points, description defaults to empty, and labels must remain distinguishable after trim/case-fold. Required photo/multiple-select answers have effective minimum `max(1, configured minimum)`. Optional absence is allowed regardless of the configured minimum; if present, the answer must satisfy its bounds. Empty text, an empty photo list, or an empty multiple selection is an explicit answer only where optional and valid. They are not interchangeable with a missing answer.

An answer set is an ordered array of `{questionId, ...AnswerPayload}` with at most one entry per question. An omitted optional question means **not answered**; do not fill it with `0`, `false`, an invented option, or `null`. Historical responses are validated/rendered using `formVersionId`, including retired labels and scales. Rating groups with changed scales remain separate in analytical projections; no implicit normalization.

Example deliberate Save, with `If-Match` from `forms.get` and one stable idempotency key:

```json
{
  "questions": [
    {
      "questionId": "q_reliability",
      "kind": "rating",
      "title": "Rate their electrical reliability",
      "required": true,
      "minimum": 1,
      "maximum": 10,
      "minimumHint": "Falling apart",
      "maximumHint": "Indestructible"
    },
    {
      "questionId": "q_notes",
      "kind": "short_text",
      "title": "Notes",
      "required": false,
      "hint": ""
    }
  ]
}
```

## Library, creation, metadata, and versions

### forms.list

- **Method/path:** `GET /v2/app/forms`. Consumer: Forms library. **Auth:** R, owned active-workspace library.
- **Query:** `q?:string` ≤120; `targetKind?`; common cursor/limit. Search name/description only, using normalized indexed text. Sort `updatedAt DESC,formId DESC`.
- **Success:** `200 {items:FormSummary[],nextCursor}`. No request body. **Errors:** common invalid query/cursor codes.
- **Cache:** depends on owned catalog revision and visible response-count revision. **Acceptance:** `T-FRM-LIBRARY`: empty versus filtered-empty, search cancellation, stable continuation, counts exclude voided records, no cross-workspace rows.

### forms.create

- **Method/path:** `POST /v2/app/forms`. Consumer: Create form. **Auth:** M for active workspace.
- **Body:** `{name,description?:string,source:{kind:"scratch",targetKind}|{kind:"template",templateId,templateVersionId}}`. Description defaults empty; template target comes from its pinned definition. No `workspaceId` accepted.
- **Success:** `201 Form`, `Location: /v2/app/forms/{formId}`, canonical ETag. Scratch has no version; a valid template copy receives an independent version 1. Both start closed.
- **Errors:** `404 template_not_found`, `409 template_withdrawn`, `422 invalid_name`. **Consistency:** idempotency required, no `If-Match` for new identity. Catalog invalidation is transactional.
- **Acceptance:** `T-FRM-CREATE`: all targets, identity remapping, no copied responses, retries after lost acknowledgement create one form.

### forms.get

- **Method/path:** `GET /v2/app/forms/{formId}`. Consumer: tab shell/settings/editor base revision. **Auth:** R; shared readers receive no management capabilities.
- **Request:** valid form ID; no query/body. **Success:** `200 Form`, canonical editable ETag. **Errors:** hidden/missing/deleted resource `404`.
- **Cache:** definition/metadata/security revision; excludes response arrivals. **Acceptance:** `T-FRM-QUESTION-LIST`, `T-FRM-SETTINGS`: current version/intake consistency, shared-read capability redaction, authorized `304` only.

### forms.update

- **Method/path:** `PATCH /v2/app/forms/{formId}`. Consumer: Settings autosave/toggle. **Auth:** M.
- **Body:** nonempty subset `{name?,description?,acceptResponses?}`; absent fields remain unchanged. Target/owner/version cannot be patched. **Success:** `200 Form` and canonical ETag.
- **Errors:** `422 invalid_name|invalid_description`; `409 definition_required` if enabling intake without an active valid version.
- **Consistency:** idempotency and form `If-Match`; one transaction, no new definition version. Serialize client autosaves against acknowledged revisions. **Cache:** invalidate form/catalog; intake policy takes effect immediately at the write boundary.
- **Acceptance:** `T-FRM-SETTINGS`: 280-character boundary, toggling closed scratch form, failed autosave preserves text, out-of-order requests cannot overwrite newer changes.

### forms.delete

- **Method/path:** `DELETE /v2/app/forms/{formId}`. Consumer: designed irreversible confirmation. **Auth:** M. **Body/query:** none.
- **Success:** `204`. Intake closes, form/responses disappear from normal reads, its public template is withdrawn, and dependent aggregates/media entitlements are invalidated. Previously copied forms remain independent.
- **Consistency:** idempotency and form `If-Match`; tombstone/audit/outbox commit atomically. Same-key retry returns original success; physical cleanup follows retention policy, with no restore route.
- **Cache:** purge private snapshots and derived projections; authorization/tombstone check precedes any cached `304`.
- **Acceptance:** `T-FRM-SETTINGS`: delayed reads/downloads cannot reveal deleted data, retries, failed transaction changes nothing, copied templates survive.

### forms.duplicate

- **Method/path:** `POST /v2/app/forms/{formId}/duplicate`. Consumer: existing form action menu. **Auth:** M.
- **Body:** `{name,versionId?:ID}`; omission pins current version inside the transaction. **Success:** `201 Form` for an independent closed copy, Location/new canonical ETag. A scratch form duplicates as scratch.
- **Errors:** `404 version_not_found`; `422 invalid_name`. **Consistency:** idempotency plus source form `If-Match`; retain internal origin only. No response, assignment, audit identity, or template publication is copied.
- **Cache/acceptance:** invalidate owned catalog; `T-FRM-CREATE` proves independent IDs and changes, concurrent source edit produces `412`.

### forms.versions.list

- **Method/path:** `GET /v2/app/forms/{formId}/versions`. Consumer: historical detail resolution and conflict recovery, not a new history page. **Auth:** R.
- **Query:** cursor/limit. **Success:** `200 {items:[{versionId,sequence,definitionSchemaVersion,createdAt,questionCount}],nextCursor}`, newest sequence first.
- **Cache:** changes only on version creation or security/lifecycle changes. **Errors:** common hidden form/cursor errors. **Acceptance:** `T-FRM-RESPONSES`: immutable historical identity, no draft leakage, snapshot pagination.

### forms.versions.get

- **Method/path:** `GET /v2/app/forms/{formId}/versions/{versionId}`. Consumer: response renderer or editor recovery. **Auth:** R.
- **Request:** path only. **Success:** `200 FormVersion`. Verify version belongs to path form; mismatch is `404 version_not_found`.
- **Cache:** immutable definition bytes, still private/revalidated because grants/deletion can change. **Acceptance:** `T-FRM-RESPONSES`: old labels/scales survive newer edits; revoked shared access never receives an old cached version.

### forms.versions.create

- **Method/path:** `POST /v2/app/forms/{formId}/versions`. Consumer: question **Save changes**, confirmed bulk deletion/reorder. **Auth:** M.
- **Body:** `{questions:Question[]}` as the complete candidate definition. **Success:** `201 Form` with new `currentVersionId` and canonical form ETag; Location points to the created immutable version.
- **Errors:** `422 invalid_definition|question_id_reused|option_id_reused`; `409 definition_unchanged`. Removed IDs stay retired; a different question kind cannot keep an existing ID.
- **Consistency:** idempotency plus canonical form `If-Match`; snapshot metadata, insert version, activate pointer, increment form revision, audit/outbox atomically. No per-keystroke draft rows or second publish call.
- **Cache/acceptance:** invalidate form/questions/catalog and version-sensitive projections; `T-FRM-QUESTION-TYPES`, `T-FRM-QUESTION-LIST` test type/limit boundaries, all-or-nothing edits, two admins, existing answers unchanged, intake preserved.

### forms.questions.list

- **Method/path:** `GET /v2/app/forms/{formId}/questions`. Consumer: Questions list/editor. **Auth:** R.
- **Query:** `versionId?:ID`, defaults current. **Success:** `200 {items:Question[],nextCursor:null,versionId:ID|null}`; at most 100, definition order. Scratch returns empty items/null version.
- **Errors:** `404 version_not_found`. **Cache:** current pointer plus definition/security revision. This projection's ETag is not a form-write precondition.
- **Acceptance:** `T-FRM-QUESTION-LIST`, `T-FRM-PREVIEW`: current/historical order, scratch empty state, no endpoint needed for temporary previews.

## Templates

Static `/templates` routes must be registered before the generic `/{formId}` matcher. Catalog reads still require an app session; publishing deliberately exposes only the selected definition to other authorized catalog users.

### forms.templates.list

- **Method/path:** `GET /v2/app/forms/templates`. Consumer: Find a template. **Auth:** authenticated `forms:read`.
- **Query:** `q?:string` ≤120; `targetKind?`; cursor/limit. **Success:** `200 {items:[Template summary without questions],nextCursor}`; stable `publishedAt DESC,templateId DESC`.
- **Cache/errors:** private catalog revision ETag; common query/cursor errors. **Acceptance:** `T-FRM-TEMPLATE`: target/search combinations, withdrawn exclusion, public creator identity only.

### forms.templates.get

- **Method/path:** `GET /v2/app/forms/templates/{templateId}`. Consumer: template preview. **Auth:** authenticated `forms:read`.
- **Query:** `templateVersionId?:ID`, defaults current. **Success:** `200 Template` with full definition and pinned version. **Errors:** `404 template_not_found|template_version_not_found`; withdrawn preview is unavailable.
- **Cache/acceptance:** immutable version plus availability revision; `T-FRM-TEMPLATE` verifies selected-version stability, no responses/assignments/private media, withdrawn creation revalidation.

### forms.templates.publish

- **Method/path:** `POST /v2/app/forms/{formId}/template`. Consumer: Settings publication confirmation. **Auth:** M.
- **Body:** `{versionId:ID,confirmPublicDefinition:true}`. **Success:** `201 {templateId,templateVersionId}` for a new publication; `200` for an already published identical source version. Only the selected immutable snapshot is copied.
- **Errors:** `409 definition_required`; `404 version_not_found`; `422 publication_confirmation_required`. **Consistency:** idempotency plus form `If-Match`; unique source-form/version mapping prevents duplicate publication beyond receipt expiry.
- **Cache/acceptance:** invalidate catalog after commit; `T-FRM-TEMPLATE` proves private fields absent, later source edits do not alter a published version, deletion withdraws catalog entry.

## Coverage, team assignments, and shifts

Assignments are scoped to one `eventId`; a form can be reused across events. `Assignment={assignmentId,target,scouterId,state}` where state is `planned|completed|locked`. A target is `{kind:"team",teamId}`, `{kind:"team_match",matchId,teamId,station}`, or `{kind:"alliance_match",matchId,alliance}`. Station is R1–R3/B1–B3; alliance is red/blue. Server roster/schedule resolves eligible targets. `(formId,eventId,target,scouterId)` is unique; several distinct scouters may share a target.

`AssignmentPlan={eventId,rosterRevision,scheduleRevision,assignments:Assignment[],revision}`. Team plans permit up to 1,000 assignment edges, an explicit complete-plan exception to the ordinary 100-operation batch bound. A completed assignment means at least one valid, nonvoid submission by that scouter for that target. It is distinct from target coverage by anyone. Removing completed/locked edges is rejected; changing future plans does not delete any response.

`Shift={shiftId,competitionLevel,fromMatchId,toMatchId,slots}`. `competitionLevel` is `quals|elims|finals`, mapped to the event's real format. `slots` has exactly R1–R3/B1–B3 arrays for team-match, or red/blue arrays for alliance-match, each containing 0–8 unique eligible scouter IDs. A plan has at most 100 shifts. Ranges are inclusive in canonical schedule order, belong to one event/level, and cannot overlap. A scouter cannot occupy two different simultaneous slots. Unknown participants leave target identities unresolved; shifts do not invent them.

### forms.assignees.list

- **Method/path:** `GET /v2/app/forms/{formId}/assignees`. Consumer: Add scouter/shift picker. **Auth:** R, owned form.
- **Query:** required `eventId`; `q?:string` ≤120; cursor/limit. **Success:** `200 {items:Scouter[],nextCursor}`, display name/ID order.
- **Errors:** `404 event_not_found`; inaccessible roster remains hidden. **Cache:** membership/eligibility revision. **Acceptance:** `T-FRM-ASSIGNMENTS`: no account/email leakage, revoked member disappears, no unauthorized scouter can later be saved.

### forms.coverage.get

- **Method/path:** `GET /v2/app/forms/{formId}/coverage`. Consumer: all three coverage variants. **Auth:** R, owned form.
- **Query:** required `eventId`; `competitionLevel?` for match targets; `filter=all|assigned|submitted|unassigned|missing_submission` default all; cursor/limit apply to team rows or whole match rows.
- **Success:** `200 {summary,items,nextCursor}`. Summary contains `eligibleTargets,coveredTargets,assignedTargets,assignmentCount,completedAssignments,eligibleMatches,fullyCoveredMatches,fullyAssignedMatches,visibleTargets`; match fields are null for team forms. Counts cover the unfiltered event/level; `visibleTargets` is after filter.
- **Count semantics:** covered targets have ≥1 active accepted response; assigned targets have ≥1 assignment. Completed assignments count distinct target/scouter edges with a matching active response. Fully covered/assigned matches require all six known team slots or both alliance slots. Incomplete match geometry is excluded from `eligibleMatches`, with `incompleteMatches` reported separately; known target slots still count in `eligibleTargets`. Zero denominators produce no percentage.
- **Rows:** team identity or complete match slot geometry; each target includes assignment/scouter summaries, valid response count, coverage state, and stable response link filters. `missing_submission` means an assigned target with no accepted response, not “late”; future matches are not labeled missed.
- **Cache/errors:** schedule/roster, assignment, response and source-policy revisions; `422 filter_not_applicable` for an incompatible target filter. **Acceptance:** `T-FRM-COVERAGE-TEAM`, `T-FRM-COVERAGE-MATCH`: distinct denominators, zero population, unknown slots, no multiple-scout count inflation.

### forms.assignments.get

- **Method/path:** `GET /v2/app/forms/{formId}/assignments`. Consumer: team manager and coverage context. **Auth:** R, owned form.
- **Query:** required `eventId`. **Success:** `200 AssignmentPlan` and canonical plan ETag; match forms expose expanded planned assignments read-only.
- **Cache:** plan/roster/schedule and completion revision; no pagination because this is one bounded editable resource. **Errors:** `404 event_not_found`. **Acceptance:** `T-FRM-ASSIGNMENTS`: unassigned roster derivable, completed/locked states authoritative, filtered coverage tag unusable as write precondition.

### forms.assignments.replace

- **Method/path:** `PUT /v2/app/forms/{formId}/assignments`. Consumer: team **Save assignments**. **Auth:** M; target must be team.
- **Body:** `{eventId,rosterRevision,assignments:[{assignmentId,target:{kind:"team",teamId},scouterId}]}` complete desired plan, ≤1,000 edges. Preserve existing IDs; new IDs are collision-checked. Server derives state.
- **Success:** `200 AssignmentPlan`, canonical plan ETag. **Errors:** `409 roster_changed|protected_assignment`; `422 wrong_target_kind|duplicate_assignment|ineligible_scouter|ineligible_target`.
- **Consistency:** idempotency and plan `If-Match`; validate entire plan and replace atomically. **Cache/acceptance:** invalidate coverage/plan; `T-FRM-ASSIGNMENTS` tests empty desired plan, protected omissions, no partial acceptance, conflict after automatic preview.

### forms.assignments.preview

- **Method/path:** `POST /v2/app/forms/{formId}/assignments/preview`. Consumer: automatic assignment dialog. **Auth:** M; team targets only.
- **Body:** `{eventId,baseRevision,rosterRevision,assignments:[same desired entries as replace],scouterIds:ID[],maximumTeamsPerPerson:integer}`; 1–100 unique scouters, maximum 0–60. Include the current local draft so preview does not discard unsaved manual changes.
- **Success:** `200 {assignments,unassignedTeamIds,loads:[{scouterId,teamCount}],baseRevision,rosterRevision}`. Fill only unassigned teams; keep existing/protected edges. Assign ordered team IDs to least-loaded eligible scouters with stable ID tie-breaking until capacity. Existing overload is reported, never removed.
- **Errors:** `409 plan_changed|roster_changed`; `422 ineligible_scouter|invalid_capacity`. **Consistency/cache:** pure calculation, no mutation, no receipt/If-Match required; body base revision checked, `no-store`. Applying preview is local until replace.
- **Acceptance:** `T-FRM-ASSIGNMENTS`: deterministic results, zero/capped capacity, explicit leftovers, preserved manual draft, repeated preview changes no database rows.

### forms.shifts.list

- **Method/path:** `GET /v2/app/forms/{formId}/shifts`. Consumer: shift manager. **Auth:** R, owned form.
- **Query:** required `eventId`. **Success:** `200 {eventId,scheduleRevision,revision,items:Shift[],nextCursor:null}` and canonical shift-plan ETag. Whole bounded plan, canonical range order.
- **Errors:** `422 wrong_target_kind` for team form. **Cache:** schedule/plan/completion revisions. **Acceptance:** `T-FRM-SHIFTS`: six/two slot schemas, inclusive range IDs, no made-up playoff participant.

### forms.shifts.replace

- **Method/path:** `PUT /v2/app/forms/{formId}/shifts`. Consumer: **Save assignments** after add/edit/duplicate/delete. **Auth:** M.
- **Body:** `{eventId,scheduleRevision,shifts:Shift[]}` complete desired plan. **Success:** `200` same canonical shift-plan DTO/ETag as list; derived assignment edges updated in the transaction.
- **Errors:** `409 schedule_changed|protected_assignment`; `422 overlapping_range|invalid_range|simultaneous_assignment|ineligible_scouter|wrong_target_kind` with field pointers.
- **Consistency:** idempotency and shift-plan `If-Match`. Preserve completed/locked resolved edges; reject a plan that would change them. No silent shrink/retarget on schedule change.
- **Cache/acceptance:** invalidate shift/expanded assignment/coverage projections; `T-FRM-SHIFTS` tests multi-scouter slots, duplicate-person rejection, range endpoints, concurrent editing, atomic deletion, and existing response preservation.

## Response lifecycle

`Response={responseId,formId,formVersionId,responseVersion,workspaceId,eventId,season,robotBuildId:ID|null,target,targetSnapshot,scouter,capturedAt,receivedAt,status,answers,correctedAt:timestamp|null}`. `responseVersion` is an integer starting at 1; `status=active|voided`. `targetSnapshot` retains captured team/match/alliance display context even if the schedule later changes. Scouter is permitted display attribution, not unrestricted account data. Envelope `meta.schemaVersion=2` identifies the API contract; `FormVersion.definitionSchemaVersion` identifies the definition format.

Store the original received response immutably and append correction/void audit revisions with actor, reason, prior revision, and timestamps. Stable submission identity/deduplication is a data boundary requirement for existing ingestion adapters: identical retries represent one submission; different payloads using the same identity are conflicts. Several scouts answering the same target remain distinct responses. This document deliberately defines no response POST/batch ingestion route or capture implementation.

### forms.responses.list

- **Method/path:** `GET /v2/app/forms/{formId}/responses`. Consumer: Responses tab and Team Lookup drilldown. **Auth:** R, enforce effective source scope for every row.
- **Query:** common `season,eventIds,sourceWorkspaceIds,robotBuildId,cursor,limit`; `q?:string` ≤120 searches target labels/team numbers/scouter display names; `teamId?`, `matchId?`, `scouterId?`, `formVersionId?`; `status=active|voided|all` defaults active, nonactive requires C.
- **Question filters:** `questionId?`; `answerState=answered|missing`; repeated `optionIds` (1–50, OR); `ratingMin?`, `ratingMax?` finite inclusive bounds with minimum ≤maximum. Answer filters require questionId and correct question kind; absence is not zero. `answered` means a valid present entry, including an explicitly permitted empty selection; `missing` means the question existed but its answer was omitted. Neither matches a version predating the question. Mixed incompatible rating scales require a pinned `formVersionId` when filtering numeric values, or `422 incompatible_question_versions`. Alliance-subject answers never satisfy robot-team aggregate filtering.
- **Success:** `200 {items:ResponseSummary[],nextCursor,formDataRevision}` sorted `receivedAt DESC,responseId DESC`. Summary contains response/form/version identity, `responseVersion`, target/snapshot, scouter, timestamps/status and optional typed `answerPreview` when questionId is supplied. Preview is `{questionId,kind:QuestionKind|null,formVersionId,definition:Question|null,answered:boolean,answer:AnswerPayload|null}`. Without an answer-state filter, a historical version predating the question can appear with null definition/kind/answer and answered=false. No full unrelated answers are downloaded.
- **Revision agreement:** `formDataRevision` identifies the authorized form/event/season/robot/source scope before question/row filters, matching `team.forms`. Responses, corrections, voids, definition changes, and effective source-policy changes advance it. If summary and list revisions differ, the client revalidates the summary instead of silently combining them.
- **Cache/errors:** response/definition/source revision; `422 invalid_question_filter`; common cursor errors. **Acceptance:** `T-FRM-RESPONSES`: two scouts stay two rows, historical versions, bounded choice filters, scope isolation, missing/zero, no unauthorized text search leakage.

### forms.responses.get

- **Method/path:** `GET /v2/app/forms/{formId}/responses/{responseId}`. Consumer: all three detail variants. **Auth:** R; voided responses require C.
- **Request:** path only. **Success:** `200 {response:Response,definition:FormVersion,media:[{mediaId,status,thumbnailMediaId:ID|null}]}`, canonical response ETag. Media status is `pending|ready|unavailable`; authorized delivery uses the [media contract](media-and-jobs.md), not durable signed URLs in answers.
- **Errors/cache:** `404 response_not_found` for missing, wrong-form or inaccessible response; response/definition/media/security revisions. **Acceptance:** `T-FRM-RESPONSES`: old labels, all types, missing media does not hide text, altered path IDs cannot cross forms/workspaces.

### forms.responses.correct

- **Method/path:** `PATCH /v2/app/forms/{formId}/responses/{responseId}`. Consumer: authorized existing detail-action infrastructure, no new edit page. **Auth:** C.
- **Body:** `{reason:string,answers:AnswerEntry[]}`; trimmed reason 1–500 code points, full replacement answer set validated against the original captured version. Target, author, capture time, and form version cannot change.
- **Success:** `200` canonical response-detail DTO with incremented responseVersion/ETag. **Errors:** `422 invalid_answer|invalid_reason`; `409 response_voided`.
- **Consistency:** idempotency and response `If-Match`; original stays immutable; correction, audit, aggregate revision/outbox commit together. **Cache/acceptance:** invalidate response, coverage and Team projections; `T-FRM-RESPONSES` verifies retired options, audit preservation, stale correction protection and missing-versus-zero.

### forms.responses.void

- **Method/path:** `POST /v2/app/forms/{formId}/responses/{responseId}/void`. Consumer: authorized existing detail confirmation; no new page. **Auth:** C.
- **Body:** `{reason:string}` trimmed 1–500 code points. **Success:** `200` canonical voided response-detail DTO/new ETag. It is excluded from default lists/counts/aggregates; original data remains available to authorized audit readers.
- **Consistency:** idempotency and response `If-Match`; audit and invalidation atomic. Already voided with a fresh command returns `409 response_voided`; same-key retry returns its original result.
- **Cache/acceptance:** invalidate affected target completion and Team projections; `T-FRM-RESPONSES` proves another valid submission keeps target covered, last submission removal changes count once, foreign/shared response cannot be voided.

### forms.responses.history

- **Method/path:** `GET /v2/app/forms/{formId}/responses/{responseId}/history`. Consumer: existing audit/detail support, not a separately designed history page. **Auth:** C.
- **Query:** cursor/limit. **Success:** `200 {items:[{responseVersion,operation,actorDisplay,reason,recordedAt,changedQuestionIds}],nextCursor}`, descending version; operation `received|corrected|voided`. Original ingestion has empty reason/changed IDs as appropriate.
- **Cache/errors:** audit/security revision; missing/foreign response `404`. **Acceptance:** `T-FRM-RESPONSES`: append-only order, no private actor email, shared reader denied, immutable original remains reconstructable server-side.

## Exports and persistence

### forms.exports.create

- **Method/path:** `POST /v2/app/forms/{formId}/exports`. Consumer: Settings Export form data. **Auth:** R for requested response scope plus `exports:create`; explicit online-only submission.
- **Body:** `{format:"csv"|"json",eventIds?:ID[],formVersionIds?:ID[],includeVoided?:boolean}`; IDs unique, event max20/version max100; default all authorized active responses. `includeVoided=true` requires C.
- **Success:** `202 {exportId,status:"queued",statusUrl}`; status URL is `/v2/app/exports/{exportId}`. **Errors:** `403 export_scope_denied`; `404 version_not_found`; common job quota errors.
- **Consistency:** idempotency plus form `If-Match`; enqueue a durable job with pinned data revision, definition versions, and effective source scope. Recheck authorization on execution/download. Writes after enqueue do not change the promised snapshot.
- **Output:** JSON retains typed answers and immutable definition snapshots. CSV uses stable question-ID columns plus a definition manifest; include response/version/target/scouter/capture/received identifiers. Preserve missing cells versus numeric zero. Escape spreadsheet-formula prefixes; media is identified by authorized media references, never long-lived public URLs.
- **Cache/acceptance:** `no-store`; shared [job/media lifecycle](media-and-jobs.md). `T-FRM-SETTINGS` tests fixed snapshots, concurrent edits, revocation, multi-version labels, formula-like text, duplicate job-start retries and async failure recovery.

Persistence separates forms, immutable versions/questions/options, assignment plans/resolved edges, shifts, original responses, correction revisions, and media links. Required indexes cover `(workspaceId,updatedAt,formId)`, `(formId,sequence)`, `(formId,eventId,target,scouterId)`, `(formId,receivedAt,responseId)`, and scoped target/question-answer projections used by Team Lookup. Unique constraints enforce stable identities, option membership, submission deduplication, and template source-version publication. Foreign keys enforce form/version/question ownership; runtime validation enforces the union and captured-version bounds.

Coverage and question aggregates use revisioned read models invalidated through the transactional outbox. The write response reflects committed state immediately; subsequent authoritative reads cannot silently return an older revision. Any explicitly pending analytical projection includes its revision/status. Server reads batch joins instead of one query per question/scouter/response and never call an external provider. Export generation and media transformations run as jobs. The common latency gates apply to interactive reads; measure realistic response counts and concurrent arrivals rather than an empty-form benchmark.
