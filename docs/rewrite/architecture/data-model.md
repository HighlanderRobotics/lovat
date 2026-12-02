# Data model and persistence boundaries

Status: proposed logical model. This is an incremental schema design, not permission to rebuild the production database or alter existing Collection contracts. Exact migrations require a separate reviewed implementation and verified backups.

## Observed database and terminology

The current [Prisma schema](../../../packages/db/prisma/schema.prisma) already contains competition teams and seasons, tournaments, matches/alliances/stations, scout reports, users, registered teams, picklists, analysis caches, import jobs, and provider fetch state. `Team.number` is currently an integer key; matches have event/level/set/match uniqueness; users carry source rules; reports are related to their scouter. `RegisteredTeam` and public competition `Team` are already separate concepts. The proposed API makes their distinct responsibilities explicit.

`teamId` means the robot/competition team being analyzed. `workspaceId` means the group that owns private application data. `sourceWorkspaceId` means where an observation originated. A report about team 8033 may belong to another team's workspace. Its source cannot change merely because its author later changes membership. API IDs are opaque strings even when legacy storage uses a natural key.

## Logical entities

| Entity | Identity and important data | Invariants and access |
| --- | --- | --- |
| `CompetitionTeam`, `TeamSeason` | Stable API ID; team number; season profile and provider mappings. | Unique team number; seasonal fields do not overwrite historical facts. |
| `Event`, `Match`, `Alliance`, `TeamMatch` | Stable IDs; season/event; competition level/set/match; stations and results. | Event/level/set/match uniqueness; explicit ordering, match status, and result provenance. |
| `Workspace` | ID; registered-team mapping; display name; optional associated competition team. | Owns private resources; public team linkage grants no membership. |
| `WorkspaceMembership` | Workspace/user; analyst or lead; nullable `workspaceDisplayNameOverride`; state and revision. | Unique pair; explicit pending/active/removed state. Effective display name is override or global profile name; no client role escalation. |
| `UserIdentity`, `UserProfile` | Internal user ID; unique issuer/subject; provider metadata; editable local display name. | Provider name seeds the local name only at initial provisioning; later login never overwrites local edits. Identity is distinct from mutable email. |
| `AppSession` | HMAC binding digest; identity/client; installation metadata; active workspace; `authenticatedAt`; status and expiries. | `authenticatedAt` comes from validated ID-token `auth_time`, never refresh `iat` or activity. Unique binding; revocation tombstone; no raw binding or provider refresh token. |
| `AuthChallenge`, `AuthorizationChangeIntent` | Expiring nonce digest/client/installation; durable restrictive-change state and fence ID. | Challenge consumed in the session transaction; unresolved intents are reconciled, never expired into restored access. |
| `SourceGrant` | Owner/source workspace, recipient, permitted data class/scope, revision. | Grant changes use restrictive authorization fencing; preferences cannot create grants. |
| `UserPreferences`, `Favorite` | User-owned validated filters and team favorites. | Unique user/preferences and user/team favorite; favorites never reveal otherwise private data. |
| `Report`, `ReportAnnotation` | Existing report mapping; immutable source/author/time; note corrections and personal flags. | Historical source is fixed. Personal flag does not alter another workspace's report reliability. |
| `Form`, `FormVersion`, `FormResponse` | Workspace; stable field IDs; immutable schema versions; versioned responses/corrections. | Preserve the exact version used to interpret answers; detailed behavior is in the forms contract. |
| `Picklist`, `PicklistItem`, `Strategy` | Workspace/owner; sharing; revision; ordered stable items and approved design content. | Unique item identity; deterministic ordering; resource-specific authorization. |
| `MediaAsset`, `ExportJob` | Owner, object key, status, size/type, expiry, provenance. | Private objects require authorized short-lived download/upload grants. |
| `ResourceRevision`, `AuthorizationRevision` | Monotonic revision per aggregate/scope. | Increment in the same transaction as the change; opaque on the wire. |
| `IdempotencyReceipt`, `OutboxEvent`, `AuditEvent` | Principal/scope/operation key, request hash, safe response or event, timestamps. | Atomic mutation linkage; at-least-once delivery; immutable audit metadata. |

These are logical names, not instructions to rename every existing table. Reuse current models when invariants fit. Add an API identity/provider mapping when needed, then migrate callers incrementally. Avoid duplicating complete report or team tables solely to expose opaque IDs.

The effective member name is `membership.workspaceDisplayNameOverride ?? profile.displayName`. A lead's `members.update` changes only the workspace override; `null` clears it and restores inheritance. A self `profile.update` changes the global Lovat display name and invalidates only member-name projections still inheriting it. It must not overwrite another workspace's explicit label or mutate historical author identity. Capture provenance and presentation aliases remain distinct from account ownership.

Store provider-owned email, verification state, avatar metadata, and provider display name separately from the editable Lovat display name. Refreshing validated identity claims may update those provider fields, but cannot reverse a profile rename or clear a membership override. Issuer/subject is the identity key; email changes are not an automatic account-linking or ownership-transfer mechanism.

## Storage and indexing

Keep PostgreSQL authoritative for membership, private resources, revisions, idempotency, and durable work. Redis is replaceable acceleration and authorization coordination, not the only copy of accepted edits. Object storage owns binary media/export artifacts, with PostgreSQL metadata and lifecycle state. The client database is an account/workspace partitioned working copy; server rows never imply local credentials.

Use explicit compound indexes following page queries: workspace plus updatedAt/id for private lists; event plus match ordering; event/team for reports; form/version/field identity for bounded response queries; owner plus job status; aggregate plus undelivered outbox sequence. The current match/event and team-match indexes are starting evidence, not proof every new query is covered. Inspect representative `EXPLAIN (ANALYZE, BUFFERS)` output during implementation, including empty scopes, large events, and many sources.

Materialized analytical views store scope, input dependency revisions, formula/version identity, generatedAt, and provenance. They do not replace raw observations. Recomputing a metric cannot silently change its definition within an API version. This phase uses a finite, registered set of season-aware metrics supporting the designed pages; it does not implement a metric definition language or general analysis editor.

## Writes, history, and deletion

Every mutable aggregate has a monotonically increasing revision. A transaction compares the supplied resource revision, verifies current permissions, applies all related row changes, increments the revision, and records its audit/outbox/receipt. For a reorder, updates to all positions and the parent revision are atomic. For a form schema save, a new immutable version and its activation are atomic. Explicitly lock the relevant aggregate or use a compare-and-swap update; never read-then-write without concurrency protection.

Corrections preserve original provenance and record author/time/reason where the design calls for it. Preserve numerical unknowns separately from zero, and distinguish provider official results from scouted estimates. AI history text is a cached derivative with source references and generation provenance; it is never the authoritative team record.

Product deletion is irreversible from the app: remove content from normal reads immediately and do not add restore routes or a recycle-bin UI. Retain only the minimal tombstone needed for sync/idempotency and noncontent audit metadata. Physically purge deleted content and linked objects within 30 days initially, subject to the separately documented backup lifecycle; a backup retention window is not an app restoration feature. Purge jobs are idempotent and monitored. Do not preserve deleted free-text notes inside generic receipts, analytics, or outbox payloads after their required processing window.

Initial retention: idempotency receipts seven days, with credential-issuing receipts limited to nonsecret metadata; delivered outbox rows seven days for diagnosis, then noncontent counters; session revocation tombstones through the associated session's absolute expiry plus seven days; content-free security audit 90 days. Before rollout, confirm these policy values against actual operational needs and document any change. Pending security intents and undelivered outbox work must not be deleted just because an arbitrary cleanup TTL elapsed.

## Migration and tests

Map every existing user/source ownership relation before introducing workspace boundaries. Backfill historical report ownership from auditable existing source data, not the author's current membership alone; unresolved rows are quarantined from private sharing until reconciled. Preserve public identifiers and legacy route adapters during transition. Add constraints after auditing violations, use staged expand/backfill/validate changes, and make rollback behavior explicit.

Database integration fixtures cover two workspaces scouting the same competition team, a transferred member, shared data later withdrawn, duplicate imports, official-result corrections, deleted items, and conflicting revisions. Test transaction rollback and constraints with actual PostgreSQL. Migration tests verify populated legacy-shaped fixtures, schema compatibility with remaining services, and no accidental widening of data visibility. See [server boundaries](server.md) and [testing](../quality/testing.md).
