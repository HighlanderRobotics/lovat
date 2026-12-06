# Caching, consistency, and performance

Status: proposed targets and algorithms. No benchmark in this draft establishes that the rewritten API already meets them.

## Define the latency objective precisely

The primary objective is **warm interactive API p90 below 50 ms at the agreed representative load**, measured from request arrival to completed response inside the API deployment region. Also record p95/p99 and errors. Report cached reads, uncached database reads, writes, and `304` responses separately; a favorable aggregate must not hide a slow important page.

Client time includes radio/wifi conditions, DNS/TLS, network round trips, server work, decoding, local database work, and rendering. A 15 ms server cannot promise a 15 ms mobile page load. ETags save response bytes and repeated decoding; a `304` still incurs a network round trip. A local database read can show useful content before revalidation. Measure navigation-to-usable-content, stale-content age, action-to-local-feedback, and action-to-server-acknowledgement independently.

Provisional engineering budgets for a warm cached request are 5 ms for parsing/JWT validation, 10 ms for shared authorization/revision checks, 10 ms for cache retrieval/serialization, and 25 ms headroom for queuing and variability. These are allocation targets, not additive percentile measurements or guarantees. The benchmark in [the runtime decision](../decisions/api-runtime.md) must identify actual bottlenecks.

## Three caches with different jobs

| Layer | Stores | Correctness boundary |
| --- | --- | --- |
| Local client database | Authorized page data, durable local edits, pending-operation state. | Account/workspace partition, recorded authorization/source revision, explicit stale/offline presentation. |
| HTTP representation cache | Exact response bytes and ETag. | Private cache policy; authorization before both body and `304`; no cross-account reuse. |
| Server Redis cache | Materialized DTOs, dependency revisions, session/policy snapshots. | Scoped keys, durable invalidation, bounded authorization leases, safe failure behavior. |

Authorization state follows [the auth protocol](auth-and-permissions.md), not ordinary stale-while-revalidate rules. A stale team statistic may be acceptable with a freshness label; a stale permission allowing private notes is not.

## Cache keys and the zero-SQL path

Use a versioned namespace such as `app:v2:<environment>:<projectionVersion>`. A view key includes resource/projection, normalized filters, season/event/build, owning workspace, effective source-set hash, authorization-policy revision, all dependency revisions, and user ID when annotations/favorites influence output. Never use only a team number as the key for a private overview. Include locale/unit choices only when they actually change representation bytes.

Normalize saved source rules as `{mode, sortedUniqueItems}` while preserving the mode. Preference/bootstrap validators include that normalized rule, because an inclusion and exclusion rule can select the same sources today but diverge when the authorized catalog grows. Analytical keys additionally include the resolved authorized source/event IDs and catalog/visibility revision. `INCLUDE []` and `EXCLUDE []` must never collide; an empty resolution gets an explicit empty-scope marker, not an omitted/all-sources key. Explicit per-request scope overrides replace only their named axes. A new source grant/catalog entry invalidates affected exclusion-based projections without mutating stored preferences or automatically changing a saved picklist's pinned scope.

Role/capability revisions also distinguish admin representations from member representations. Never serve cached admin editor metadata, creator-private resource contents, key-management responses, or mutation receipts to a member after a role reduction. Authorization checks precede both cache access and `304`; a page becoming read-only must update its capabilities even if its visible data values are unchanged.

The coherent-hit path is: validate JWT, read current session/policy/fence state, obtain the dependency revision, read the materialized response, recheck authorization revision before release, and send exact bytes or a validated `304`. It performs **zero PostgreSQL queries**, including authentication, user lookup, last-seen updates, access counters, and analytics. Redis/network work remains. Missing or expired authorization leases and incomplete projections are misses, not hits disguised in the benchmark.

The initial positive authorization lease is five seconds; refresh it only on demand with a coalesced authoritative read. An expired lease cannot be extended merely because Redis is available. Missing state, cache restart, or an unresolved authorization-change intent requires rehydration or denial. Check pending durable authorization intents while rehydrating so a lost Redis fence cannot resurrect old permissions. A service unable to determine safe access returns `503 authorization_state_unavailable`, never stale private content.

Coalesce concurrent fills by scope with a short distributed lease and deadline; abandoned leases expire. This fill lease is different from a security deny fence, which must never expire into permission restoration. Bound total in-flight fills to protect PostgreSQL during cache loss. A brief cache outage may degrade to explicitly rate-limited direct reads when authorization is authoritative; avoid unlimited database fan-out.

## Durable invalidation and read-your-writes

Every accepted change increments its aggregate/dependency revision and writes an outbox event in the same transaction. After commit, publish the newest revision to Redis monotonically. The worker can retry delivery; duplicate or out-of-order events cannot decrease a revision. A “delete cache then write database” sequence is prohibited because a racing reader can repopulate obsolete data.

On a fill, capture dependency revisions and authorization context, query/build from a consistent database snapshot, then compare those revisions before installing the result. A changed dependency rejects the fill. The cache entry carries the revisions used, materialization timestamp, and projection version. Use compare-and-set publication rather than unconditional `SET`. For multiple inputs, maintain a revision vector or a coarser scope revision; do not pretend one unrelated table's updatedAt validates an entire overview.

Normal data invalidation is eventually delivered; its initial operational target is p99 within two seconds of commit. This is not sufficient for a user's just-saved edit. A successful mutation returns its authoritative DTO and scoped `meta.dataRevision`. The client applies it locally immediately and may send `X-Lovat-Min-Revision` on the next dependent GET. That opaque signed token identifies the required scope revision; it is not a permission token. The server must return a representation at least that fresh, perform a bounded authoritative read, or return `503 revision_not_available`. It cannot answer a min-revision request with an older `304`. This prevents lost invalidation delivery from making a successful save visually disappear.

The mutation handler attempts immediate revision publication, while the durable outbox covers a crash after commit. If the database committed but publication failed, return the durable result and revision; do not falsely report a rolled-back write. Authorization reductions use the stricter fence/acknowledgement protocol and cannot use this ordinary eventual-delivery exception.

Cache TTLs control resource use, not correctness. Initial DTO TTL is five minutes with bounded jitter; revision changes make old keys unreachable earlier. Rebuilding an unchanged canonical editable resource preserves its exact bytes and ETag, including `generatedAt` derived from the durable version time. Otherwise a five-minute cache expiry would manufacture conflicts for unchanged offline drafts. Analytical projections use separately versioned materialization timestamps. An expired analytical DTO may be displayed locally with a stale label only when policy still allows it. Authentication/bootstrap responses, secrets, signed download grants, and sensitive transient job credentials use HTTP `no-store`.

## Query and client requirements

Build page-oriented projections so a team overview is not a waterfall of per-card requests. Keep large tabs independently fetchable. Precompute costly aggregates on data change, batch related lookups, select only required columns, and index query predicates and ordering. A cache miss should not call provider APIs, invoke AI generation, or scan every report. Bound heatmap points/time bins, chart series, and table rows in each endpoint contract.

The client renders its local snapshot immediately, revalidates in the background when appropriate, and writes response data plus sync metadata in one local transaction. Apply an incoming response only if it still matches the current account/scope and is at least as new as local confirmed state. Abort or ignore requests from an earlier filter/navigation generation. Deduplicate identical in-flight reads; serialize token refresh. Replaying an offline edit preserves its original idempotency key and precondition; a `412` requires conflict handling, not silent last-write-wins.

Local data freshness must be understandable: show last successful refresh, pending local changes, and unavailable values distinctly. Do not replace a populated local page with a blocking spinner just because a network refresh began. Keep heavy decoding, database work, and chart transforms off the main rendering path where measurements show contention. This document specifies synchronization primitives only; it does not add Collection transfer flows or undesigned database-management pages.

## Observability and acceptance

Trace request total, JWT verification, authorization lookup, cache hit/miss/fill, SQL/pool wait, serialization, and worker lag using stable operation IDs. Track hit rate by projection and effective scope without high-cardinality raw source IDs in metric labels. Server performance monitoring is separate from PostHog product analytics. Sampling and asynchronous flush must not introduce SQL or blocking provider calls into a hit path.

Required tests include a cache hit with a SQL spy proving zero statements; ETag stability across request IDs; conditional GET after source removal or admin-to-member downgrade; source-rule order/deduplication equivalence without mode conversion; different cache keys for `INCLUDE []` and `EXCLUDE []`; new authorized source behavior under both modes; cross-season rule preservation; cache-fill/write race; crash before and after outbox publication; Redis restart/fence loss; out-of-order revision events; lost mutation response followed by retry; min-revision reads; connection-pool saturation; cold process/DB wake; and unreliable mobile networks. Load tests must use actual authorization and realistic payloads, with failure and timeout rates reported beside latency. Stop expanding optional benchmarks when the specified gate is resolved; keep regression scenarios for the concrete risks found.

## Scouting coverage and Strategy forecast keys

Scouting coverage/roster is keyed by workspace, event, schedule/roster/shift/report revisions and grace-policy projection checkpoint. It is not keyed by mutable personal analytical source selectors. Keep canonical shift-plan validator stable when counts change; refresh derived coverage after valid reports, grace deadlines and accepted plan writes. Own-report lists additionally key the caller's private flag state where included. Hypothetical match/alliance forecasts key the exact slot composition, event/build and reviewed model versions plus resolved authorized scope; no stale payload from another composition. Predicted ranking materialization keys the whole eligible qualification cohort and official results/rules/input revisions; rank globally before page/search. Bound queue and fill concurrency, coalesce identical authorized computation, reauthorize on result read/publication, and return pending on a miss rather than calling upstream APIs or synchronously recomputing an event. Measure pending-to-ready separately from warm read latency.
