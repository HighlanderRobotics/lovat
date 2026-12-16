# Preferences, workspace administration, profiles and keys API

All routes inherit [API conventions](conventions.md): authenticated app session and active workspace for workspace-scoped operations, stable success envelope, `X-Request-Id`, problem errors, pagination, response validation and conditional requests. Existing-resource changes require `If-Match` and retriable mutations require `Idempotency-Key` unless explicitly exempted below. Canonical editable representations exclude volatile usage/count data and signed URLs so their validators are stable. Page behavior is in [Settings](../pages/settings-and-administration.md).

## Shared schemas and policy

| Type | Fields and constraints |
| --- | --- |
| `Preferences` | `season: integer`, `currentEventId: string\|null`, `teamSourceRule: SourceRule<number>`, `tournamentSourceRule: SourceRule<string>`, `revision`, `updatedAt`. SourceRule is `{mode:INCLUDE\|EXCLUDE,items:[]}` with the canonical validation in [conventions](conventions.md). Numeric items are source team numbers; string items are legacy tournament keys. Both empty lists are valid: EXCLUDE means all authorized, INCLUDE means none. Null is invalid for either rule. |
| `PreferenceOptions` | `kind`, `items`, `nextCursor`; common option fields `{label,secondaryLabel?,selected,available}` plus the discriminated value/mapping fields below. Only authorized/selectable options are listed. Labels are display data, not identity. |
| `Profile` | `userId`, `displayName` (nullable before first confirmation; otherwise 1–80 Unicode characters after trim), `displayNameConfirmed`, `email`, `avatarMediaId\|null`, `membershipSummary`, `capabilities`, `revision`, `updatedAt`. Provider email is readonly here. |
| `Workspace` | `workspaceId`, `teamId`, `teamNumber`, `verifiedContactEmail\|null`, `season`, `stats:{reportsSubmitted,matchesScouted,eventsScouted,asOf}`, `memberCount`, `capabilities`, `revision`. Stats are a separate read projection and must not churn the canonical contact/membership validators. |
| `Member` | `membershipId`, `userId`, effective `displayName`, `workspaceDisplayNameOverride: string\|null`, `role: member\|admin`, `joinedAt`, `capabilities`, `revision`, `updatedAt`. Effective name is override if present, otherwise local Profile displayName. `role` is the target membership role; `capabilities` describes the caller’s permitted actions on this member resource, not a client-editable grant. No password, invitation secret or unrelated memberships. |
| `EmailChange` | `changeId`, `status: pending\|verified\|expired\|canceled`, `maskedAddress`, `expiresAt`, `resendAfter`, `revision`. Never return the verification token in the API. |
| `ApiKey` | `keyId`, `name` (1–80 characters), `prefix`, `scope: workspace_read`, `createdBy`, `createdAt`, `revokedAt\|null`, `revision`. Canonical detail excludes secret and volatile usage. List adds `{lastUsedAt\|null,requestCount,usageAsOf}`. |

Preference changes are caller-owned and queueable when they reference known cached choices. Every other mutation below is online-only with current authorization. Recent-auth checks use stored validated ID-token `auth_time` through `AppSession.authenticatedAt`; refreshed access-token `iat` or last activity cannot renew it. A stale proof requires a fresh challenge/login. Admin means the current workspace `admin` role plus the named capability, not a global administrator. Members have no access to management endpoints except the explicitly limited `members.get` reader; their own profile/preferences/session operations and explicit Contact us submission remain personal self-service. A prohibited action on a visible resource returns `403 permission_denied`; hidden objects return `404 resource_not_found`. The [role matrix](../architecture/auth-and-permissions.md#roles-and-capability-policy) is authoritative. Private account data is visible only to self and explicitly authorized membership views. All create/delete/change operations audit actor, target, outcome and revision without storing secrets in audit payloads.

### preferences.get

**Route:** `GET /v2/app/preferences`

Returns `200 Preferences` for the caller's active workspace; no query/body. Either role may read their own preferences. Strong ETag uses durable preference revision/time. Bootstrap contains this same canonical representation, not an alternate selection format. `304` is allowed after current authorization. Defaults for a newly created preference row are `teamSourceRule:{mode:"EXCLUDE",items:[]}` and `tournamentSourceRule:{mode:"EXCLUDE",items:[]}`. A corrupt stored rule is `503 source_preferences_unavailable`, never a fallback to all sources. Test default creation separately from migration, both modes and empty cases, account/workspace partitioning and stable ETag across cache refill.

### preferences.options

**Route:** `GET /v2/app/preferences/options`

Query: required `kind=current_events|source_teams|source_tournaments`, required `season`, optional `q` up to 80 characters, common cursor/limit. Both roles may read their own authorized selector choices. Returns `200 PreferenceOptions` with the following discriminated item values:

| Kind | Option identity and value | Selection meaning |
| --- | --- | --- |
| `current_events` | `eventId:string`; value is the canonical event ID | Matches `Preferences.currentEventId`. |
| `source_teams` | `teamNumber:number`, `sourceWorkspaceId:string`; value is the numeric team number | Evaluate the saved `teamSourceRule` against this source; do not persist the opaque workspace ID as a rule item. |
| `source_tournaments` | `tournamentKey:string`, `eventId:string`; value is the existing tournament key | Evaluate `tournamentSourceRule`; canonical event IDs remain the analytical query identity. |

Order event options by relevant date then stable identity, source teams by team number then identity. Current events may include applicable public competition events; source tournaments are eligible data events after source authorization. `selected` reflects the persisted rule, not whether an option happens to be on the current page. A source-team number resolves through the verified workspace mapping; ambiguous mappings must be resolved during migration rather than guessed. Search/pagination never exposes denied source names. All-mode includes authorized options beyond the current page. Cache privately by policy/preference revision and normalized query. Test missing/revoked source, duplicate labels, typed rule values, pagination and selector state across season changes.

### preferences.update

**Route:** `PATCH /v2/app/preferences`

Either role may update their own preferences as personal self-service. Body is a nonempty subset of `season`, `currentEventId`, `teamSourceRule`, and `tournamentSourceRule`; unknown fields and raw-array/null replacements fail validation. Each supplied rule replaces that whole rule atomically, with required uppercase `mode` and typed `items`; omission leaves it unchanged. Maximum 1,000 items per rule, normalized to a stable sorted unique representation without changing mode. Numeric items are positive safe integers; tournament keys are case-sensitive, nonempty strings up to 128 characters. Follow [conventions](conventions.md) for exact normalization and authorization semantics.

`If-Match` references `preferences.get`. Validate the resulting current event and season together. Source rules retain tournament keys across seasons; the active season bounds resolved data, so switching season or current event does not erase or silently rewrite either saved rule. Well-formed unmatched/stale rule items remain inert selectors and reveal no inaccessible metadata. Source selection cannot grant access. An explicit resolved analytical query using a denied `sourceWorkspaceId` still fails `403 source_scope_denied` under its separate contract.

Returns `200 Preferences` with new ETag/revision; semantically unchanged normalized values may return the existing version. Errors include `400 invalid_request` for malformed rule shape/mode/types and `422 invalid_scope` for domain-invalid values or combinations, `412 revision_conflict`, and `503 source_preferences_unavailable` if corrupt stored preferences prevent a safe update. Invalidate caller bootstrap and scope-dependent query keys after commit; preserve saved picklist scopes. Offline queued updates preserve both mode and items and revalidate against current authorization on reconnect.

Example PATCH body (illustrative source selections):

```json
{
  "teamSourceRule": { "mode": "EXCLUDE", "items": [] },
  "tournamentSourceRule": { "mode": "INCLUDE", "items": ["2026cacc"] }
}
```

Tests cover INCLUDE/EXCLUDE with empty and populated arrays, exclusion of one source, newly authorized sources, a subset larger than half the current options remaining INCLUDE, cancellation, current-event/season changes preserving rules, invalid/null input, retry equivalence after item sorting, stale offline preferences and source loss without widening. An INCLUDE-empty result must render zero sourced observations, not fall back to all data.

### profile.get

**Route:** `GET /v2/app/me`

Returns the caller's canonical `Profile`, `200`/`304`, private cache. Self profile is available without active membership; before confirmation displayName may be null or provider-seeded and displayNameConfirmed false. Do not accept a user ID to read another person's global profile. Member detail is a separate scoped endpoint. Test self-only fields and stable canonical ETag.

### profile.update

**Route:** `PATCH /v2/app/me`

Body `{displayName}`; no email/role/workspace fields. Available to own session without membership. A successful valid explicit save confirms the name once even if unchanged from a provider seed; persist displayNameConfirmed with the profile revision and refresh bootstrap. Current self session, `If-Match`, idempotency required. Return `200 Profile`; invalidate inheriting member display-name projections and caller bootstrap without replacing workspace overrides or historical author IDs. `422 invalid_display_name` preserves input. Names are Unicode-normalized for validation, not converted to ASCII. Test trimming, emoji/Unicode length, concurrent rename, next-login preservation and no privilege escalation through extra fields.

### profile.delete

**Route:** `DELETE /v2/app/me`

No body. Available to the authenticated self without active membership as well. Require fresh authentication within five minutes, explicit UI confirmation and idempotency; `If-Match` references the self profile. Return `202 {deletionId,status:"accepted"}` after durable account-deletion acceptance and access revocation. `409 last_admin` prevents orphaning an active workspace, with membership changes and the last-admin check in one transaction; `403 reauthentication_required` requests current identity proof. Remove identity access and queue provider/data-policy cleanup; retained team-owned report attribution is pseudonymous/non-login as specified in [data model](../architecture/data-model.md). Client locks immediately. Test all memberships/sessions, provider cleanup failure, retries and audit content limits.

### workspace.get

**Route:** `GET /v2/app/workspace`

Query `season?` defaults to active preference. Admin with `workspace:manage` receives the designed management summary. Returns `200 Workspace`; counts refer to nonvoid accepted reports, distinct match IDs with eligible reports, and distinct event IDs, respectively. `memberCount` counts active memberships. These are workspace-owned data, not the user's selected external-source totals. Read projection has its own ETag; email updates use the email-change resource rather than this live-summary validator. Test counting grain and no cross-workspace/source mixing.

### workspace.requestEmailChange

**Route:** `POST /v2/app/workspace/email-changes`

Body `{email}` with normalized valid address up to 254 characters. Current admin and recent authentication required; idempotency required. Return `201 EmailChange` and Location. Store one active challenge per workspace; requesting a new address cancels the previous challenge. Persist a hashed random one-use verification token, proposed 30-minute expiry, and durable email-delivery work. Do not change the verified email yet. Limits: three initial requests/hour/workspace. Errors `422 invalid_email`, `429 rate_limited`. Test old-email retention, no token logging and transactional enqueue.

### workspace.emailChangeStatus

**Route:** `GET /v2/app/workspace/email-changes/{changeId}`

Current admin only; returns `200 EmailChange`, private `no-store` while pending. This visible verification dialog is an explicit polling exception: every five seconds for its first minute, then every 15 seconds, stopping when backgrounded/dismissed or terminal. An inaccessible challenge is `404`. Test verified/expired/canceled transitions and no disclosure of the full pending address to unrelated users.

### workspace.resendEmailChange

**Route:** `POST /v2/app/workspace/email-changes/{changeId}/resend`

No body; admin and idempotency required. Return `202 EmailChange` with new `resendAfter`; at least 60 seconds between sends, at most five per challenge. Replace the token atomically; prior token becomes invalid. `409 challenge_closed` for completed/canceled challenges; `429` includes Retry-After. This is an explicit transition, not a generic PATCH. Test duplicate delivery requests and only latest token acceptance.

### workspace.cancelEmailChange

**Route:** `DELETE /v2/app/workspace/email-changes/{changeId}`

Admin, idempotency; no body. Monotonic cancellation is an explicit If-Match exception. Return `204`, including safe repeated cancellation; canceling an already verified change returns `409 already_verified`. Invalidate pending token/delivery work where still cancellable. Test cancel-versus-verify atomic ordering.

### workspace.verifyEmailChange

**Route:** `POST /v2/app/workspace/email-changes/{changeId}/verify`

Body `{token}`; admin session for the same workspace plus single-use challenge proof. Use idempotency; no If-Match because the one-time challenge performs the state transition. Return `200 {status:"verified",verifiedContactEmail,revision}` and invalidate workspace/bootstrap caches. Token expires, is hashed at rest and is removed from the navigated URL immediately by the app link handler. `410 challenge_expired`, `409 challenge_closed`, `422 invalid_proof`; rate-limit without logging proof. Test replay, wrong workspace, simultaneous verification/cancellation and token exclusion from analytics.

### members.list

**Route:** `GET /v2/app/members`

Query `q?` up to 80 characters, `role?:member|admin`, `eligibleForPromotion?:boolean`, cursor/limit. Admin management capability required for this designed management flow; existing assignee pickers receive only their approved member summary through Forms. Return `200 {items:Member[],nextCursor}` ordered by normalized display name and ID. Cache by membership-policy revision. Test role filter, duplicate names, eligibility and revoked membership.

### members.get

**Route:** `GET /v2/app/members/{membershipId}`

Current member may read a limited same-workspace profile when reached from an authorized user reference; management fields/actions require admin. Return `200 Member` with effective capabilities and stable ETag. Email is omitted unless explicitly required and authorized. Unauthorized/nonexistent ID returns `404`. Test viewer/admin/self variants, member management-field redaction, member mutation denial and policy-dependent response tags. A member’s own global rename still goes through `profile.update`, never this resource.

### members.update

**Route:** `PATCH /v2/app/members/{membershipId}`

Body `{workspaceDisplayNameOverride:string|null}` implements the designed admin rename dialog. Nonnull values are trimmed 1–80 characters; null clears the override and restores the current Profile name. Admin with `members:manage`, current target ETag and idempotency required; self global rename uses `profile.update`. This is a workspace display label, not a provider-profile mutation. Return `200 Member`. `422` invalid name, `404` out of scope, `412` revision conflict. Test precedence, clearing override, target ownership and no role mutation through this route.

### members.promote

**Route:** `POST /v2/app/members/promotions`

Body `{members:[{membershipId,etag}]}` with 1–100 unique IDs. Admin with `members:manage`, recent authentication and idempotency. Each target must still have `state:"active"` and `role:"member"`; already-admin targets are ineligible; compare all target versions in one transaction. Return `200 {promotedIds,role:"admin",membershipRevision}`; no partial batch success. `409 eligibility_changed` or `412 revision_conflict` returns safe target error identifiers. Durable restrictive/privilege-change authorization handling follows the auth architecture. Test concurrent promotion/removal, duplicate IDs, self/admin selection, member denial, atomic rollback and legacy SCOUTING_LEAD/ANALYST-to-admin/member boundary mapping. Neither a target role field nor capabilities may be supplied by the caller.

### members.remove

**Route:** `DELETE /v2/app/members/{membershipId}`

Admin with `members:manage`, recent authentication, target If-Match and idempotency; no body. Return `204` only after membership access is disabled, the restrictive authorization fence/current policy is visible, and invalidation/revocation work is durable, following the auth protocol. `409 last_admin` prevents orphaning; hold the workspace membership lock through the active-admin check and removal so concurrent removals cannot both pass. This removes current-workspace membership, not another user's global account. Preserve historical author references and remove future assignment eligibility; existing assignments show unavailable assignee until reassigned. Test last-admin races, target session scope, shared-source caches and attribution.

### apiKeys.list

**Route:** `GET /v2/app/api-keys`

Admin with `api_keys:manage`; common cursor/limit, active keys by createdAt descending. Return list of `ApiKey` plus delayed usage summary. No secret, token hash or complete credential appears. Cache privately with a short usage freshness window; list ETag is not the canonical key edit validator. Test never-used keys, large counters and cross-workspace isolation.

### apiKeys.get

**Route:** `GET /v2/app/api-keys/{keyId}`

Same policy, returns canonical `ApiKey` with stable ETag excluding usage counters. Revoked keys remain readable to management for the retention period with `revokedAt`, then `404`. This endpoint never reveals a key secret. Test stable ETag despite traffic and absence of secret material.

### apiKeys.create

**Route:** `POST /v2/app/api-keys`

Body `{name}`; admin, recent auth and idempotency. Return `201 {key:ApiKey,secret}` once with `Cache-Control:no-store`. Generate at least 256 random bits, retain only a keyed hash for authentication, and use an identifying nonsecret prefix. Scope is fixed `workspace_read`; no privileged app session access. Public API enforcement must support that scope before this feature is enabled; public resource routes are outside this spec.

**Secret delivery exception:** the idempotency receipt stores the created key ID but never the secret. A retry after a completed creation returns `409 secret_delivery_unavailable` with an authorized `createdResourceId`; the UI offers revoke/recreate. It must not generate a second key or pretend the secret is recoverable. Test lost response, concurrent duplicate request, no analytics/log/cache persistence and key scope enforcement.

### apiKeys.rename

**Route:** `PATCH /v2/app/api-keys/{keyId}`

Body `{name}`; admin, If-Match from canonical key detail and idempotency. Return `200 ApiKey`; secret and permissions remain unchanged. `409 key_revoked`, `422 invalid_name`, `412 revision_conflict`. Invalidate key list/detail. Test usage updates do not produce false conflicts.

### apiKeys.revokeMany

**Route:** `POST /v2/app/api-keys/revocations`

Body `{keyIds:string[]}` with 1–100 unique authorized IDs; admin, recent auth, idempotency. Return `200 {revokedIds,alreadyRevokedIds,authorizationRevision}`. Monotonic revocation is an If-Match exception; only the explicitly confirmed IDs are affected. All ownership checks happen before a batch transaction; unknown/out-of-scope target returns generic `404` and no partial revocation. Enforce the auth-cache revocation bound. Test mixed already-revoked keys, concurrent use and cache failure.

### contact.create

**Route:** `POST /v2/app/contact`

Body `{subject,message}`: trimmed subject 1–120 characters, message 1–280; plain text. Authenticated self (including an account without membership), idempotency; proposed maximum five accepted requests/hour/user. Return `202 {contactId,status:"accepted"}` once the message and delivery outbox are durable. Server attaches authorized account context and current workspace context only if present and authorized, not arbitrary recipient fields. Do not expose a send-to-any-address proxy. Content is private and excluded from request-body logs/analytics. Test duplicate submit, delivery retry, Unicode boundaries, rate limit and no external send before explicit user submission.
