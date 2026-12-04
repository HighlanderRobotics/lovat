# Local data, offline behavior and synchronization

## Scope and user-visible promise

This phase supports cached reading and durable editing for designed Dashboard workflows. It does not implement Collection, QR/report ingestion, `.lovat` import, nearby sharing or database merging. Those earlier goals require their own designed intake/reconciliation flows. Keep source IDs, revisions and provenance extensible so they can be added without replacing the data model.

“Saved on this device” means the local transaction completed. “Synced” means the server accepted the specific operation. A network spinner, optimistic UI update or background retry is not a server acknowledgement. Page-level notices use the shared Magnolia status/banner pattern; there is no new Sync Center page.

## Local storage model

| Store | Required fields and purpose |
| --- | --- |
| `resource_snapshots` | `userId`, `workspaceId`, `resourceType`, `resourceId`, canonical scope hash, payload/schema version, ETag, stable generated time, last validated time, source revision |
| `query_snapshots` | Query key, ordered resource references or bounded aggregate payload, cursor, completeness and freshness; invalidated independently from drafts |
| `source_preferences` | Confirmed and draft `teamSourceRule`/`tournamentSourceRule` objects, preference ETag/revision, mapped authorized catalog revision, and resolved scope metadata kept separately |
| `drafts` | Local draft ID, owner partition, resource/type, base ETag, full editable value or deterministic change set, local revision, created/updated time |
| `outbox` | Operation ID/idempotency key, resource dependencies, method/operation ID, validated payload, base ETag, state, attempts, retry time, last safe error code |
| `media_cache` | Authorized media ID, variant, local path/blob reference, byte count, content hash, expiry and last access; no embedded signed URL as permanent identity |
| `sync_metadata` | Per-partition schema version, last successful authorization, pending invalidation markers and compact tombstones |

Index query keys and resource identity. Keep drafts and outbox changes in one transaction so an acknowledged local edit cannot be lost between persistence and queueing. Use monotonic local revisions for draft replacement; timestamps alone are not conflict resolution. Local database files contain private data: protect using the OS application sandbox and available device data protection. Secure tokens and session binding secrets belong in secure storage, not the ordinary database or localStorage. A separate encryption layer may be required by the eventual device policy; do not claim the basic SQL plugin encrypts files automatically.

## Offline operation matrix

| Action | Offline behavior | Reconnect behavior |
| --- | --- | --- |
| Read Home/team/match/scouting/forms/picklists/strategy | Show cached authorized scope, last refreshed time and missing sections. A cache miss shows a reconnect message, not an empty factual result. | Conditional GET, merge snapshot, invalidate dependent derived views |
| Select an already cached event/source filter | Both roles may change their own view immediately; preserve the complete rule mode/items and show whether scope is fully cached. | Validate source access and save/reconcile the personal preference without changing its mode |
| Edit form definition/assignments/shifts | Admin only: persist a local draft. Explicit Save records pending work; no claim that Collection or other devices see it. Members retain the authorized read view. | Revalidate admin role and base version, submit atomically or surface conflict |
| Edit standard scouting shift plan | Admin may preserve a device draft, clearly unsaved to the team; no offline submission/outbox. Members read only. | Explicit review of latest schedule/ETag and explicit online Save; reconcile lost acknowledgement; never silently retarget old shift ranges. |
| Select hypothetical teams / view forecasts | Both roles may select locally; only exact-input authorized cached results are shown as stale. Missing slots or different inputs clear prior totals. | Request exact current composition, scope and model revision; ignore obsolete generations. |
| Login/team join/registration/source introduction | Preserve nonsecret setup context only; no new authority or credentials from cache. | Resume from bootstrap and claim status; all account/membership transitions require explicit online operation. |
| Create a form/picklist | Admin only: keep a local draft with a temporary local ID. Server creation occurs on reconnect; dependent work waits for returned permanent ID. Members cannot create local resource drafts. | One idempotent create, then dependent writes after current admin authorization |
| Change picklist weights/order or strategy notes/board | Admin only: local transaction, immediate usable projection and pending save indicator. Members see shared content without editor/autosave controls. | Current admin authorization, resource-specific precondition, and deterministic retry |
| Favorite a team | Queue an explicit desired boolean, not an invert/toggle command. | Idempotent desired-state update |
| API key create/revoke, membership/role/email changes, deletion, logout-all | Online-only; explain unavailability before starting. Local logout is always available. | Require a fresh user action; do not auto-replay |
| Export/contact | Preserve the form/selection locally; do not promise delivery. | Explicit submit when connected; contact is never silently sent later |

Only operations documented as queueable may enter the outbox. Permissions remain server-enforced; caching an old `canEdit` value never authorizes a write. An observed admin-to-member change immediately disables shared editors and blocks their queued writes. Preserve a draft only while the user retains permission to read its content; do not automatically replay it on a later promotion. Require fresh validation and an explicit Save. A member may still manage their own preferences, favorites, profile, and sessions as documented personal self-service, without gaining shared-resource edit rights.

Resolve source rules against the last validated authorized catalog when disconnected, then intersect with available cached observations. `EXCLUDE []` means all authorized sources, not "all rows currently cached"; a partial cache must remain labeled partial. `INCLUDE []` means an intentional empty observation selection, even when previous all-source snapshots remain on disk. On reconnect, refresh authorization/catalog revisions before resolving rules again. Newly available authorized sources can enter an exclusion rule's selection, but do not enter a fixed inclusion rule. Changing season/current event preserves stored tournament selectors from other seasons. Do not overwrite a rule with the resolved subset merely because only some sources are available offline.

## Replay algorithm

1. On foreground, usable connection or explicit retry, verify/restore the session and current capabilities. HTTP reachability and authorization are distinct from Wi-Fi state.
2. Claim one queued operation per resource in dependency order; unrelated resources may use bounded concurrency, initially four. Persist the claim so a crash can safely retry it.
3. Send the same idempotency key and original body on retries. Send the recorded `If-Match` where required. A timeout is an unknown outcome, not a failed transaction.
4. On success, atomically install the returned version, remove or mark the operation acknowledged, and clear only the matching local draft revision. A later local edit remains pending.
5. On `401`, pause and restore authentication once; on `403`, stop the operation and show access loss; on `412`, retain the draft and fetch the latest representation; on `422`, preserve input and show field errors. A member's formerly authorized admin operation is blocked even when its idempotency key or ETag is still valid. Do not retry these indefinitely.
6. Retry transport/`429`/transient `5xx` failures with exponential backoff and jitter, honoring `Retry-After`. Cap background retry frequency and battery use. Resume on foreground without assuming the operating system permits continuous background execution.

Never reorder operations that depend on one another. Coalesce unsent desired-state preference updates and replaceable draft snapshots only if the original has never been sent. After a request may have reached the server, its idempotency record must remain recoverable. Outbox retention must not exceed the server idempotency retention without a fresh state check; expired operations enter a review state instead of blind replay.

## Conflict handling

Automatic merge is limited to proven independent changes. Different strategy note resources can save independently; the same note uses a base version. Different whiteboard objects may eventually support operation-level merge, but draft 1 uses whole-board optimistic concurrency. Form versions, assignment plans and picklist order are cohesive structures and must not be merged by last-write-wins timestamps.

On conflict, show an inline banner and a dialog in the existing page: explain that the resource changed, offer **Load latest** or **Keep my draft**, and preserve a recoverable local copy. A deliberate overwrite, if allowed by policy, requires reapplying the draft to the newly fetched version and a new explicit Save. It is not implemented by removing `If-Match`. No new full conflict-management page is implied.

Deletes produce tombstones, invalidate queries and stop pending edits to the deleted resource. The user may copy appropriate text from a retained local draft, but cannot recreate a deleted server resource by replaying an old operation. Shared-source revocation invalidates the affected cache partition and derived views.

## Cache scope and authorization lifetime

**Proposed policy:** cached private data may be viewed on an already authenticated device for up to seven days after that user/workspace/source scope was last successfully authorized, while no revocation has been observed. Bind the lease to the user, workspace, visibility revision and resolved authorized source set. An unrelated successful GET cannot renew every cached private dataset. If bootstrap reports a changed authorization revision without enough information to identify removed grants, lock previous private snapshots until their scopes are revalidated. This supports an event weekend. After the lease expires, lock private views until reauthentication and scoped validation; keep unsent drafts isolated. Deployment policy may shorten this window. This is an explicit offline availability/security tradeoff, not a promise of instantaneous revocation while disconnected.

On online revocation, immediately lock inaccessible content, clear affected snapshots/media and stop corresponding outbox work. Losing write access while retaining member read access removes editors and blocks drafts rather than clearing still-authorized shared reading. Losing source read access clears affected observations and derived views; the saved rule can retain its unavailable selectors without retaining their data. On account switch, close one partition before opening the next; queued work never changes owner. On logout, clear tokens and visible caches. If unsent work exists, show a discard confirmation using the existing dialog pattern before deleting it. User-requested local logout must not wait for the network; best-effort remote session termination is separate.

Initially cap disposable cache to 250 MiB per installation, evicting least-recently-used media first. Never evict unsynced drafts to satisfy a cache budget. Report storage-full before saying an edit is saved. A browser may evict storage outside the app's control; request persistent storage where supported and test eviction recovery. Do not claim browser persistence equals a native file guarantee.

## Synchronization transport

Draft 1 uses the resource APIs and conditional GETs already specified. On successful mutations, invalidate a typed dependency graph: a form response affects its coverage/aggregates; a source preference affects query scope; a strategy note affects its plan; a role change affects authorization. Poll only visible/relevant resources with bounded cadence and stop when backgrounded. Push invalidation may be added later through the same repository interface.

There is deliberately no generic `/sync` endpoint that accepts arbitrary table mutations or entire database files. A future delta protocol must specify authorization-scoped cursors, tombstone retention, snapshot consistency and resumption before it is adopted. This phase can deliver reliable local use without coupling clients to the server's physical schema.
