# App API conventions

Status: proposed implementation contract. All Dashboard operations in this specification use `https://api.lovat.app/v2/app`. Existing public and legacy API contracts remain separate. These conventions apply unless an endpoint explicitly documents an exception.

## Contract ownership

`packages/contracts` will own framework-neutral request schemas, response schemas, enums, problem codes, and generated OpenAPI. It must not import Elysia, Prisma, application source, native plugins, or environment variables. `apps/api` adapts those contracts to Elysia. The client imports built contract/client packages through normal package dependencies. Every package retains its own manifest, lockfile, build, and checks; this proposal does not introduce a root workspace.

Use one runtime schema source compatible with JSON Schema and TypeScript, initially TypeBox subject to the runtime spike. Generate OpenAPI and client types from it. Do not maintain three independent hand-written definitions. Database records are never serialized directly; DTO projections explicitly select public fields. See [server architecture](../architecture/server.md).

## Identity, authorization, and scope

- Resource IDs are opaque, case-sensitive strings, 1–128 characters, URL encoded as path segments. Clients cannot infer ownership or sort order from them. Preserve mappings to legacy numeric/composite keys internally. Source-rule items are an explicit compatibility exception: `teamSourceRule.items` contains source team numbers and `tournamentSourceRule.items` contains legacy tournament keys; neither array contains opaque workspace IDs.
- `teamId` identifies a competition team; `teamNumber` is an integer for display/search. `workspaceId` owns private reports, forms, strategy, and membership. These are different identities.
- Protected requests send `Authorization: Bearer <Auth0 access JWT>` and `X-Lovat-Session: <opaque session binding>`. Registration is the documented exception. See [authentication](auth.md).
- The active workspace comes from the validated session. It may be null for a pre-membership or explicitly skipped account. Only explicitly account-level operations (auth, own profile/session/contact and onboarding) or separately documented public-only read projections can run without membership. All workspace-bound operations fail closed; do not fabricate a Member role or reuse the prior workspace. Do not trust a workspace ID supplied in a body, arbitrary header, cursor, or cached object. Resource ownership and effective source grants are checked on every operation.
- Product roles are `admin` and `member`. Admins have full access within their owning workspace; members have read-only or no access to shared resources. Shared-resource mutations require current admin role plus the named capability. The [permission matrix](../architecture/auth-and-permissions.md#roles-and-capability-policy) defines the narrow personal self-service/read-derived export exceptions. Legacy enum names are accepted only at the compatibility boundary, never as v2 role input.
- Page responses may include `capabilities` or booleans such as `canEditNotes`. They guide presentation; server policy remains authoritative. A visible resource with a prohibited operation returns `403 permission_denied`; inaccessible objects return the uniform `404` without disclosing existence.
- App API keys and worker credentials do not become interchangeable with interactive sessions. The API-key management resource creates credentials for explicitly permitted external scopes; those credentials do not authorize `/v2/app`.

Shared analytical query fields are `season` (integer), `eventIds` (at most 20 unique IDs), `sourceWorkspaceIds` (at most 50 unique IDs), and `robotBuildId` (one ID). Encode query arrays as repeated keys, for example `eventIds=a&eventIds=b`; reject comma-separated ambiguity. Sort/deduplicate only after validation when producing a normalized scope key. Endpoint-specific filters may narrow these limits. These are resolved request/snapshot scope arrays, **not** the persisted source preferences. Omitted filters resolve the validated rules below against the authorized catalog and page context; an explicitly supplied empty query array is invalid. A valid stored `INCLUDE` rule with no items instead resolves to an empty observation set, with no silent fallback to all sources. An unauthorized explicit workspace selection returns `403 source_scope_denied`; it never silently broadens access. Missing or foreign private objects return `404 resource_not_found`.

### Source-rule contracts

Preferences, bootstrap, local preference drafts, and legacy adapters preserve `teamSourceRule: SourceRule<number>` and `tournamentSourceRule: SourceRule<string>`, where `SourceRule<T>` is `{mode: "INCLUDE" | "EXCLUDE", items: T[]}`. `items` has a maximum of 1,000 entries per rule; team numbers are positive safe integers and tournament keys are nonempty case-sensitive strings of at most 128 characters. Reject unknown fields, invalid modes, mixed types, null rules, and malformed values. Canonicalize valid arrays by deduplicating and sorting while **preserving the supplied mode**: team numbers use ascending numeric order; tournament keys use locale-independent ordinal order without case-folding or whitespace rewriting. Persisting a rule must not convert it to a nullable resolved ID array.

| Rule | Meaning within the currently authorized source universe |
| --- | --- |
| `{mode: "EXCLUDE", items: []}` | All available authorized sources; the default for newly initialized preferences. |
| `{mode: "INCLUDE", items: []}` | No sourced observations; valid and distinct from all. |
| `{mode: "INCLUDE", items: [8033]}` | Only observations originating from source team 8033, when authorized. |
| `{mode: "EXCLUDE", items: [8033]}` | Every authorized source except source team 8033. |

The same semantics apply to tournament keys. A source team is the observer's organization, not the competition team being analyzed. Source rules filter authorized observations; they never grant access. Resolve numeric team selectors through the registered-team/workspace mapping, and tournament keys through the event mapping, before producing `sourceWorkspaceIds`, `eventIds`, and a scope revision. `INCLUDE` remains fixed when new sources appear; `EXCLUDE` admits newly authorized sources unless excluded. Preserve stale selectors without disclosing inaccessible metadata; an unmatched selector contributes no source. New explicit opaque workspace IDs still require current access and receive the uniform denial above.

A route-specific explicit query array replaces only its named preference axis, while omitted axes continue to use saved rules; the resulting scope must still pass authorization and fixed event/season constraints. Preserve cross-season tournament keys in preferences. Changing the active season or current event bounds the requested data but must not discard or rewrite those rules. Saved picklist/ranking scopes retain resolved IDs and pinned dependency revisions rather than changing whenever a user's preference rule changes. An empty observation scope does not erase independently public official match/team data. Defaults apply when creating genuinely new settings, never as error recovery for corrupt stored settings. Return `503 source_preferences_unavailable` when a stored rule cannot be validated and require repair; do not use `EXCLUDE []` as a fallback. See [legacy compatibility](../architecture/legacy-compatibility.md) for verified old-code behavior and migration requirements.

## JSON and HTTP

Successful JSON uses this envelope:

```json
{
  "data": { "items": [], "nextCursor": null },
  "meta": {
    "schemaVersion": 2,
    "generatedAt": "2027-01-02T18:20:00.000Z",
    "dataRevision": "rev_opaque"
  }
}
```

`data` is the endpoint's exact schema. Lists use `{items, nextCursor}`; totals are omitted unless explicitly cheap and required by the design. `dataRevision` is optional for non-data operations. For a canonical editable resource, `generatedAt` is derived from its durable resource/version time; its entire representation is deterministic for resource, policy, and projection revisions. A cache expiry or refill must not change that body or its ETag. Analytical projections may use their own persisted materialization version/time. Per-request correlation belongs in the `X-Request-Id` response header, **not** a freshly changing success-body field; otherwise strong ETags cannot truthfully identify identical bytes. Timestamps are UTC RFC 3339 strings. Counts are integers; unknown values are `null`, never zero. Numeric output must be finite. Decimal precision, units, sample count, provenance, and missing-data treatment belong in metric schemas.

Requests use JSON UTF-8 unless otherwise documented. Reject unknown write fields, invalid enum values, duplicate singleton query parameters, malformed dates, and unsafe numeric values. Do not coerce an empty string into zero or a boolean. Trim human labels where specified; preserve intentional note line breaks. Render user text as text, not HTML. Do not expose database columns merely because they exist.

Default limits are 1 MiB decompressed request JSON, 2 MiB uncompressed serialized response JSON, 8 KiB request target, 16 KiB aggregate headers, 50 list items, and a hard maximum of 100 list items. Routes may specify lower response ceilings. A paginated response that would exceed its byte budget returns fewer complete items and a continuation cursor; never silently truncate prose, arrays, or a record's content. A nonpageable response that cannot fit must use an explicitly documented bounded projection/job contract or return `503 projection_too_large`, not an incomplete success. Batch endpoints default to at most 100 operations; individual contracts must declare smaller caps when required. Media transfers use bounded object-storage uploads, not base64 in JSON. Interactive requests have a two-second server deadline; a sub-50 ms latency objective is a performance target within that ceiling, not a promise that every request waits two seconds.

### Pagination

`cursor?: string` is opaque, signed, and bound to the normalized filters, sort order, effective source policy, workspace, and snapshot revision. `limit?: integer` defaults to 50 and ranges from 1–100. Use keyset pagination with a unique tiebreaker, not offset pagination. A cursor cannot grant access to a different workspace or a previously removed source. Return `400 invalid_cursor` for malformed/mismatched cursors; `409 cursor_expired` for a snapshot no longer retained. The client restarts that list while preserving user filters. Snapshot retention is 15 minutes initially; longer exports have a separate job contract.

## Validators and concurrency

Cacheable GETs return a strong quoted `ETag` and `Cache-Control: private, no-cache`. HTTP cache revalidation is separate from the server's Redis materialization cache. Store stable serialized representation bytes and derive the validator from those bytes plus the projection/version identity. Compression variants need their own strong validator and `Vary: Accept-Encoding`, or must be served without transformation. Private responses must not enter a public CDN cache.

For `If-None-Match`, authenticate and authorize first, then evaluate against the current authorized representation. `304` carries no JSON body and returns the current ETag and cache headers. A matching stale tag from a removed workspace must never produce `304`. Honor standard HTTP list/wildcard syntax only where valid; do not compare raw strings with ad hoc splitting. [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#name-conditional-requests) defines conditional request semantics.

`X-Lovat-Min-Revision` may carry the opaque scoped revision returned by a preceding mutation. Dependent GETs must meet that minimum or return `503 revision_not_available`; an older cache entry or `304` is insufficient. Reject a malformed token with `400 invalid_revision` and a token for a different request scope with `409 revision_scope_mismatch`. This header never grants source access. See [cache consistency](../architecture/caching-and-performance.md).

Existing-resource edits require `If-Match` from the canonical editable resource GET. Reject missing preconditions with `428 precondition_required` and a changed resource with `412 revision_conflict`. A failed edit does not update any fields or increment a revision. List items may expose a `resourceEtag` for that canonical resource when a design offers editing directly from a list. Projection tags from charts or filtered lists cannot serve as another object's write precondition. Authorization is checked independently of validator validity. Monotonic security revocation and desired-state user annotations may explicitly waive `If-Match`; their endpoint must explain why concurrent execution cannot overwrite unrelated edits.

## Idempotency and transactions

Create, edit, destructive, and job-start operations require `Idempotency-Key`, unless explicitly exempted for safe desired-state operations. Use a UUID or similarly random 16–128 character value, generated once per logical action and preserved across network retries. The server keys a receipt by principal, workspace, operation ID, and key; it hashes normalized input, path parameters, and relevant preconditions. The same key with different input returns `409 idempotency_mismatch`.

Claim the receipt and execute the mutation in one database transaction. Concurrent requests for the same key cannot both apply. Replays re-check current authorization and return the original result with `Idempotency-Replayed: true`; revocation prevents a replay from exposing a previously authorized response. A still-running operation returns `409 operation_in_progress` with `Retry-After`. Receipts last seven days by default. A stable business identity or submission ID must separately prevent duplicates beyond that window. Do not assume receipt expiry authorizes repeating a payment-like or irreversible action.

The transaction writes the resource, its revision, audit record when needed, and durable outbox event together. Network calls, email, analytics, and cache invalidation occur after commit. A transaction retry is bounded and only retries demonstrably safe work. Credential-issuing operations retain only nonsecret receipt metadata and never replay the original secret. Each endpoint specifies its one-time delivery and lost-response recovery exception; do not add encrypted credential-receipt storage solely to reproduce that response.

## Problems and status codes

Errors use `Content-Type: application/problem+json` with no success envelope:

```json
{
  "type": "https://api.lovat.app/problems/revision-conflict",
  "title": "This item changed",
  "status": 412,
  "code": "revision_conflict",
  "detail": "Reload the current version before saving your changes.",
  "requestId": "req_opaque",
  "fieldErrors": [{ "path": "/name", "code": "too_long", "message": "Use at most 80 characters." }]
}
```

`fieldErrors` is optional and uses JSON Pointer paths. `detail` must not contain SQL, stack traces, identity-provider responses, secrets, or private object existence. Stable `code` drives behavior; localized text does not. Problem documents follow [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html).

| Status | Intended use |
| --- | --- |
| 200 / 201 | Read/update or creation; `201` also returns `Location`. |
| 202 | Durable job accepted with job ID and status URL; not work held only in process memory. |
| 204 / 304 | Successful empty response or authorized unchanged representation; no JSON body. |
| 400 / 422 | Malformed shape/query versus well-formed input violating a domain rule. |
| 401 | Missing/invalid/expired credentials or revoked session; include appropriate `WWW-Authenticate`. |
| 403 / 404 | Known permitted context but action denied, or hidden/missing private resource. |
| 409 / 412 / 428 | State/idempotency conflict, stale revision, missing required precondition. |
| 413 / 415 / 429 | Size, media type, or rate limit; `429` includes `Retry-After`. |
| 503 / 504 | Required dependency or authorization state unavailable, or deadline exceeded. |

Rate limits are layered by IP before login and by principal/workspace/operation after login. Proposed initial token buckets refill at 300 ordinary reads/minute/user with burst capacity 30, and 60 writes/minute/user with burst capacity 15. Expensive job creation additionally permits at most 10 starts/hour/workspace. These are tuning defaults, not measured capacity; validate them under competition traffic and multiple devices for one user. Shared IPs at events must not be mistaken for one user. A `304` still consumes a read token because authorization and dependency work occurred.

The client permits at most six concurrent API reads across features, deduplicates identical requests, and polls visible live data no more frequently than every 15 seconds with jitter. Job-status polling backs off through 2, 5, 10, then 30 seconds, honors `Retry-After`, and stops when complete, failed, hidden, or backgrounded. Coalesce replaceable unsent autosaves with at least a one-second debounce or use explicit Save. These cadence defaults do not replace resource-specific freshness labels. Retry GETs with bounded jitter; never blindly retry a mutation without its original key. A 401 permits one serialized Auth0 credential refresh, followed by one retry; `session_revoked` goes directly to signed-out state.

Browser CORS uses exact production/development origin allowlists and explicitly permits the credential, precondition, idempotency, and minimum-revision headers. Expose ETag, X-Request-Id, Retry-After, Location, and Idempotency-Replayed. Do not use credentialed wildcard origins. This bearer/header contract does not silently add cookie authentication; a future cookie adapter must specify CSRF protection.

## Endpoint documentation and required checks

Every operation uses this template and a unique stable operation ID:

```markdown
### resource.operation

- Method/path: `GET /v2/app/resource/{id}`.
- Consumer and purpose: designed page and triggering action.
- Authorization: principal, capability, ownership/source constraints.
- Request: exact path/query/header/body schemas and bounds.
- Success: statuses, DTO, side effects, response headers.
- Errors: domain-specific codes in addition to conventions.
- Consistency: transaction, idempotency, revision/precondition behavior.
- Cache: policy, ETag and dependency invalidation.
- Acceptance: positive, boundary, unauthorized, concurrent, and offline retry cases.
```

All endpoints require contract validation and integration coverage for authorization across two workspaces, response redaction, limits, errors, and cancellation. Writes additionally test rollback, duplicate/concurrent retries, stale revisions, and outbox durability. GETs test matching/nonmatching ETags and authorization changes before `304`. See [testing](../quality/testing.md).

## Operational reads and read-derived tools

The [Scouting API](scouting.md) uses the explicit current workspace/event operational scope: personal analytical source rules do not filter owned assignments, roster or received reports. Do not generalize this exception to analytical endpoints or foreign sources. Direct inspection of an already authorized report also remains distinct from selecting it for analytical calculations. The [Strategy tools](strategy.md#saved-plans-and-read-only-analytical-tools) are scoped read projections, allowed to both roles; ephemeral input selection or a bounded internal materialization job is not a workspace mutation. User-facing editor preview POSTs still require admin capability. Recheck all authorization/cache boundaries.
