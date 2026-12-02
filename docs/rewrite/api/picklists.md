# Picklists API

All operations use [common conventions](conventions.md). The [page spec](../pages/picklists.md) defines the scoring algorithm and interaction. Fixed season metrics are ordinary versioned configuration; these endpoints do not implement MDEF or arbitrary expressions.

## Resource schemas

`PicklistScope` is `{season,eventId,eventIds,sourceWorkspaceIds,robotBuildIdsByTeam?}`. `eventId` identifies the participant cohort; `eventIds` (1–20) selects analysis inputs; sources are 1–50 authorized IDs. The optional build map contains at most 256 team-ID/build-ID pairs; every build must belong to its keyed team and season. Omitted entries mean all eligible builds for that team under the declared aggregation policy. Save an explicit resolved scope, never an implicit mutable global preference. Capture resolved build selections in the ranking snapshot and pass only the selected team's build to Team Lookup. Scope is immutable after creation in draft 1. A cohort is capped at 256 teams; larger events return an explicit unsupported-cohort error rather than truncating.

`PicklistDefinition` contains `{picklistId,name,ownerUserId,workspaceId,visibility:"private"|"workspace",mode:"weighted"|"manual",scope,weights:[{metricId,weight}],algorithmVersion,manualOrder:string[]|null,cohortRevision,revision,createdAt,updatedAt,capabilities}`. Name is 1–80 characters; at most 32 unique known metrics; weight is finite 0–6 in increments of 0.5; at least one is positive. Catalog entries contain metric ID/label/unit/value type/direction/aggregation/minimum sample count/categorical mapping version. No client formula.

`PicklistRanking` contains `{picklistId,rankingSnapshotId:string|null,definitionRevision,inputRevision,computedAt,status:"ready"|"stale"|"pending"|"unavailable",rows:[{teamId,teamNumber,name,position,score:number|null,scoreStatus:"complete"|"insufficient_data",missingMetricIds}],cohortRevision}`. A nonnull snapshot ID binds definition, input, cohort, resolved per-team builds, algorithm and applicable manual order. Weighted rows sort on full precision; manual rows follow saved order. Ready/stale rows describe exactly that snapshot; pending/unavailable without a prior snapshot use null identity and empty rows. A stale snapshot may only be shown for the current definition; changed weights never reuse old scores as if newly computed. Ranking is a derived resource with its own ETag. `PicklistContribution` adds the same snapshot ID plus raw values, units, sample counts, normalized value, weight, contribution and cohort rank per metric. A response never contains its own content-hash ETag inside the canonical bytes; a parent may include a child resource's tag.

Readers need owner access or authorized workspace visibility plus all applicable source grants. Private lists are owner-only even for leads. Workspace lists are editable by owner or a lead with `picklists:manage`; other readers can duplicate. Mutations audit revisions and invalidate dependent ranking/contribution snapshots. Queueable operations: create/update/mode/reorder against a locally known resource; sharing/deletion/export require online authorization. Replays always recheck permissions.

### picklists.catalog

**Route:** `GET /v2/app/picklists/catalog`

Query required `season` and `eventId`, optional canonical source/event filters. Returns `200 {catalogVersion,metrics,cohort:{teamCount,revision},availableInputRevision}`. Include eligibility and missing-input reason for metrics, not arbitrary user-authored code. Private cache key includes normalized scope, catalog and source-policy revision. Test season labels, categorical mapping, unknown metric exclusion and availability without claiming a zero-valued metric.

### picklists.list

**Route:** `GET /v2/app/picklists`

Query `q?` (80 characters), `eventId?`, cursor/limit. Returns `{items:[{picklistId,name,creatorLabel,visibility,mode,updatedAt,capabilities}],nextCursor}` in updatedAt descending/ID order. Only accessible records; no private definition in list metadata. Strong private ETag bound to membership/visibility revision. Test two-user private lists, shared source revocation, name search and cursor filter binding.

### picklists.create

**Route:** `POST /v2/app/picklists`

Body `{name,scope,weights}`. Authenticated member with `picklists:create`, Idempotency-Key; no client owner/workspace fields. Create private weighted definition and return `201 PicklistDefinition`, ETag and Location. Enqueue or perform bounded deterministic ranking materialization; the create response need not pretend scores are ready. `422 invalid_weights|invalid_scope`, `409 unsupported_cohort`, `403 source_scope_denied`. For offline creation, keep a temporary local draft until the server returns its permanent ID. Test duplicate retry, all-zero weights, source validation and transactional invalidation.

### picklists.get

**Route:** `GET /v2/app/picklists/{picklistId}`

Returns canonical `200 PicklistDefinition`/`304`; authorize visibility and source scope first. The ETag changes for definition/mode/order/sharing revisions, not incoming report data. This is the validator for definition edits. `404` for nonexistent/inaccessible resource. Test ETag stability across cache refill and new reports, immutable owner and safe capability projection.

### picklists.ranking

**Route:** `GET /v2/app/picklists/{picklistId}/ranking`

Returns `200 PicklistRanking` for up to 256 cohort rows; maximum encoded response 256 KiB. Bounded whole-cohort delivery enables complete offline ordering without misleading pagination; scoring explanations need separately cached contribution details or complete local inputs. If fresh recomputation is pending, return an eligible prior snapshot with explicit stale status or `status:"pending"` without fabricated rows. Honor minimum-revision consistency behavior. Data inputs may change scores; manual order must remain stable. Cache by definition, cohort, algorithm, input and policy revisions. Test corrected report invalidation, no partial-cohort ranking and pending/ready transitions.

### picklists.team

**Route:** `GET /v2/app/picklists/{picklistId}/team/{teamId}`

Required query `rankingSnapshotId` pins the displayed ranking, including its weights and algorithm, not merely raw input data. Returns `200 PicklistContribution` for that snapshot. `409 snapshot_expired` prompts a coherent refresh; `409 incompatible_snapshot` rejects an ID from another picklist. Retain interactive snapshots for at least 15 minutes, and pin any snapshot used by an accepted export until the job completes. A team outside the snapshot cohort is `404`. Contributions sum before rounding; include explicit unavailable reasons. Test equal-valued cohorts, lower-is-better, missing samples and independent rounding without arithmetic contradiction.

### picklists.preview

**Route:** `POST /v2/app/picklists/preview`

Body `{scope,weights,algorithmVersion?}` with the same validation as create. Returns `200 PicklistPreview`, defined as `Omit<PicklistRanking,"picklistId"|"rankingSnapshotId"|"definitionRevision"> & {previewId:string,candidateDefinitionHash:string}`. It has no persistent resource identity. This is a side-effect-free read computation: no Idempotency-Key/If-Match required, no durable persistence, strict body/CPU limits and separate proposed rate limit 12/minute/user. Prefer local preview when complete authorized inputs are cached. No provider fetch or unbounded aggregation during this call; unavailable materialization returns `503 preview_not_ready` with Retry-After. Test client/server parity and limit enforcement.

### picklists.update

**Route:** `PATCH /v2/app/picklists/{picklistId}`

Body nonempty subset `{name,weights}`. Owner/authorized editor, canonical If-Match and Idempotency-Key. Return `200 PicklistDefinition`; atomically validate resulting configuration and increment revision. Scope fields are immutable and rejected as unknown input. A different scope requires creating another list from the desired context; no undesigned scope-edit workflow is implied. Changing weights does not silently switch manual mode. Test concurrent edit, invalid/all-zero weights, mode preservation and rollback.

### picklists.setMode

**Route:** `PUT /v2/app/picklists/{picklistId}/mode`

Body `{mode:"weighted"|"manual",rankingSnapshotId?}`; editor, definition If-Match, idempotency. Return `200 PicklistDefinition`. Entering manual mode captures the exact displayed ready ranking; `rankingSnapshotId` is required and must bind the current definition/cohort and remain available. Reset to weighted uses preserved weights/current eligible inputs after explicit UI confirmation. It can return a pending ranking state separately. Repeating the current desired mode is a safe no-op. `409 ranking_not_ready|ranking_changed|snapshot_expired`; `412` stale definition. Test unlock snapshot, reset cancellation and preserved weights.

### picklists.reorder

**Route:** `PUT /v2/app/picklists/{picklistId}/order`

Body `{teamIds,cohortRevision,acceptCohortChange?:boolean}` containing every active cohort ID exactly once, maximum 256. Editor, If-Match, idempotency; mode must be manual. Return `200 PicklistDefinition`. Validate set equality, no duplicates and the latest event cohort atomically. When the saved cohort differs, require `acceptCohortChange:true` after the existing confirmation and replace order/cohort together. `409 weighted_mode|cohort_changed`, `422 invalid_permutation`, `412` conflict. No sequence of per-row requests. A GET may display appended entries as a clearly marked reconciliation preview but never commits it. Test permutations, concurrent roster/reorder changes, offline retry and one save per completed gesture.

### picklists.share

**Route:** `PUT /v2/app/picklists/{picklistId}/sharing`

Body `{visibility:"workspace"}` implements Share to team; no public URL or arbitrary target workspace. Owner with `picklists:share`, current online auth, If-Match and idempotency. Return `200 PicklistDefinition` after validating that input-source permissions permit sharing within the active workspace. `403 source_not_shareable`, `412` conflict. Invalidate list/definition visibility caches. Re-sharing is a no-op. Unshare UI is not currently designed; no additional product control is implied. Test private-to-shared exposure and derived-score access after grant revocation.

### picklists.duplicate

**Route:** `POST /v2/app/picklists/{picklistId}/duplicates`

Body optional `{name}`; authorized reader, source definition If-Match and idempotency. Return `201 PicklistDefinition` with new ID, current caller owner and private visibility. Copy definition/mode/manual order, not original audit history/creator or stale derived score ownership. Recompute from the validated current inputs. `403 source_scope_denied`, `412` stale original. Test private copy independence, source policy and retry identity.

### picklists.export

**Route:** `POST /v2/app/picklists/{picklistId}/exports`

Body `{format:"csv",rankingSnapshotId}`; reader with `exports:create`, current online auth, definition If-Match and idempotency. Return common `202 {exportId,status:"queued",statusUrl}`. Export exactly the selected compatible definition/ranking snapshot including mode, position, score, missing flags, weights and contribution columns. Pin that snapshot for the job. `409 snapshot_expired|incompatible_snapshot` requests refresh rather than mixing revisions. Use [shared jobs](media-and-jobs.md). Test manual order, incomplete teams, quoted text and same-row contribution consistency.

### picklists.delete

**Route:** `DELETE /v2/app/picklists/{picklistId}`

No body; owner or permitted shared-list lead, current online auth, If-Match and idempotency. Return `204` after irreversible product deletion/tombstone and durable cache invalidation. Queued edits cannot resurrect it. Previously generated exports are invalidated according to deletion/source policy. Test stale confirmation, unauthorized lead access to private list, replay, orphan cleanup and pending local edit handling.
