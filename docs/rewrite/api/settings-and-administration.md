# Preferences, workspace administration, profiles and keys API

All routes inherit [API conventions](conventions.md): authenticated active workspace, stable success envelope, `X-Request-Id`, problem errors, pagination, response validation and conditional requests. Existing-resource changes require `If-Match` and retriable mutations require `Idempotency-Key` unless explicitly exempted below. Canonical editable representations exclude volatile usage/count data and signed URLs so their validators are stable. Page behavior is in [Settings](../pages/settings-and-administration.md).

## Shared schemas and policy

| Type | Fields and constraints |
| --- | --- |
| `Preferences` | `season: integer`, `currentEventId: string\|null`, `sourceWorkspaceIds: string[]\|null` (1–50 unique IDs if nonnull), `sourceEventIds: string[]\|null` (1–20 if nonnull), `revision`, `updatedAt`. Null selects all currently authorized items in season; an empty explicit list is invalid. |
| `PreferenceOptions` | `kind`, `items`, `nextCursor`; items `{id,label,secondaryLabel?,selected,available}`. Only authorized/selectable IDs. Labels are display data, not identity. |
| `Profile` | `userId`, `displayName` (1–80 Unicode characters after trim), `email`, `avatarMediaId\|null`, `membershipSummary`, `capabilities`, `revision`, `updatedAt`. Provider email is readonly here. |
| `Workspace` | `workspaceId`, `teamId`, `teamNumber`, `verifiedContactEmail\|null`, `season`, `stats:{reportsSubmitted,matchesScouted,eventsScouted,asOf}`, `memberCount`, `capabilities`, `revision`. Stats are a separate read projection and must not churn the canonical contact/membership validators. |
| `Member` | `membershipId`, `userId`, effective `displayName`, `workspaceDisplayNameOverride: string\|null`, `role: analyst\|lead`, `joinedAt`, `capabilities`, `revision`, `updatedAt`. Effective name is override if present, otherwise local Profile displayName. No password, invitation secret or unrelated memberships. |
| `EmailChange` | `changeId`, `status: pending\|verified\|expired\|canceled`, `maskedAddress`, `expiresAt`, `resendAfter`, `revision`. Never return the verification token in the API. |
| `ApiKey` | `keyId`, `name` (1–80 characters), `prefix`, `scope: workspace_read`, `createdBy`, `createdAt`, `revokedAt\|null`, `revision`. Canonical detail excludes secret and volatile usage. List adds `{lastUsedAt\|null,requestCount,usageAsOf}`. |

Preference changes are caller-owned and queueable when they reference known cached choices. Every other mutation below is online-only with current authorization. Recent-auth checks use stored validated ID-token `auth_time` through `AppSession.authenticatedAt`; refreshed access-token `iat` or last activity cannot renew it. A stale proof requires a fresh challenge/login. Lead means the current workspace role plus the named capability, not a global administrator. Private account data is visible only to self and explicitly authorized membership views. All create/delete/change operations audit actor, target, outcome and revision without storing secrets in audit payloads.

### preferences.get

**Route:** `GET /v2/app/preferences`

Returns `200 Preferences` for the caller's active workspace; no query/body. Any authenticated member may read their own preferences. Strong ETag uses durable preference revision/time. Bootstrap may include the same values, but this is the canonical editable resource. `304` is allowed after current authorization. Test defaults, all-versus-selected modes, account/workspace partitioning and stable ETag across cache refill.

### preferences.options

**Route:** `GET /v2/app/preferences/options`

Query: required `kind=current_events|source_workspaces|source_events`, required `season`, optional `q` up to 80 characters, common cursor/limit. Returns `200 PreferenceOptions`; order events by relevant date then ID, workspaces by team number then ID. Current-events may include public competition events applicable to the workspace; source-events are those with authorized eligible data. All-mode applies server-side beyond the current option page. Cache privately by policy revision and normalized query. Test missing/revoked source, duplicate labels, pagination and search not revealing hidden source names.

### preferences.update

**Route:** `PATCH /v2/app/preferences`

Body is a nonempty subset of editable `Preferences` fields; unknown fields fail validation. `If-Match` references `preferences.get`. Validate the resulting complete scope atomically, including event season. Returns `200 Preferences` with new ETag/revision; unchanged values may return the existing version. Errors include `422 invalid_scope`, `412 revision_conflict`, `403 source_scope_denied`. Invalidate caller bootstrap and scope-dependent query keys. Test all/null semantics, current-event changes without silently rewriting source events, retries and stale offline preferences.

### profile.get

**Route:** `GET /v2/app/me`

Returns the caller's canonical `Profile`, `200`/`304`, private cache. Do not accept a user ID to read another person's global profile. Member detail is a separate scoped endpoint. Test self-only fields and stable canonical ETag.

### profile.update

**Route:** `PATCH /v2/app/me`

Body `{displayName}`; no email/role/workspace fields. Current self session, `If-Match`, idempotency required. Return `200 Profile`; invalidate inheriting member display-name projections and caller bootstrap without replacing workspace overrides or historical author IDs. `422 invalid_display_name` preserves input. Names are Unicode-normalized for validation, not converted to ASCII. Test trimming, emoji/Unicode length, concurrent rename, next-login preservation and no privilege escalation through extra fields.

### profile.delete

**Route:** `DELETE /v2/app/me`

No body. Require fresh authentication within five minutes, explicit UI confirmation and idempotency; `If-Match` references the self profile. Return `202 {deletionId,status:"accepted"}` after durable account-deletion acceptance and access revocation. `409 last_lead` prevents orphaning an active workspace; `403 reauthentication_required` requests current identity proof. Remove identity access and queue provider/data-policy cleanup; retained team-owned report attribution is pseudonymous/non-login as specified in [data model](../architecture/data-model.md). Client locks immediately. Test all memberships/sessions, provider cleanup failure, retries and audit content limits.

### workspace.get

**Route:** `GET /v2/app/workspace`

Query `season?` defaults to active preference. Lead with `workspace:manage` receives the designed management summary. Returns `200 Workspace`; counts refer to nonvoid accepted reports, distinct match IDs with eligible reports, and distinct event IDs, respectively. `memberCount` counts active memberships. These are workspace-owned data, not the user's selected external-source totals. Read projection has its own ETag; email updates use the email-change resource rather than this live-summary validator. Test counting grain and no cross-workspace/source mixing.

### workspace.requestEmailChange

**Route:** `POST /v2/app/workspace/email-changes`

Body `{email}` with normalized valid address up to 254 characters. Current lead and recent authentication required; idempotency required. Return `201 EmailChange` and Location. Store one active challenge per workspace; requesting a new address cancels the previous challenge. Persist a hashed random one-use verification token, proposed 30-minute expiry, and durable email-delivery work. Do not change the verified email yet. Limits: three initial requests/hour/workspace. Errors `422 invalid_email`, `429 rate_limited`. Test old-email retention, no token logging and transactional enqueue.

### workspace.emailChangeStatus

**Route:** `GET /v2/app/workspace/email-changes/{changeId}`

Current lead only; returns `200 EmailChange`, private `no-store` while pending. This visible verification dialog is an explicit polling exception: every five seconds for its first minute, then every 15 seconds, stopping when backgrounded/dismissed or terminal. An inaccessible challenge is `404`. Test verified/expired/canceled transitions and no disclosure of the full pending address to unrelated users.

### workspace.resendEmailChange

**Route:** `POST /v2/app/workspace/email-changes/{changeId}/resend`

No body; lead and idempotency required. Return `202 EmailChange` with new `resendAfter`; at least 60 seconds between sends, at most five per challenge. Replace the token atomically; prior token becomes invalid. `409 challenge_closed` for completed/canceled challenges; `429` includes Retry-After. This is an explicit transition, not a generic PATCH. Test duplicate delivery requests and only latest token acceptance.

### workspace.cancelEmailChange

**Route:** `DELETE /v2/app/workspace/email-changes/{changeId}`

Lead, idempotency; no body. Monotonic cancellation is an explicit If-Match exception. Return `204`, including safe repeated cancellation; canceling an already verified change returns `409 already_verified`. Invalidate pending token/delivery work where still cancellable. Test cancel-versus-verify atomic ordering.

### workspace.verifyEmailChange

**Route:** `POST /v2/app/workspace/email-changes/{changeId}/verify`

Body `{token}`; lead session for the same workspace plus single-use challenge proof. Use idempotency; no If-Match because the one-time challenge performs the state transition. Return `200 {status:"verified",verifiedContactEmail,revision}` and invalidate workspace/bootstrap caches. Token expires, is hashed at rest and is removed from the navigated URL immediately by the app link handler. `410 challenge_expired`, `409 challenge_closed`, `422 invalid_proof`; rate-limit without logging proof. Test replay, wrong workspace, simultaneous verification/cancellation and token exclusion from analytics.

### members.list

**Route:** `GET /v2/app/members`

Query `q?` up to 80 characters, `role?:analyst|lead`, `eligibleForPromotion?:boolean`, cursor/limit. Lead management capability required for this designed management flow; existing assignee pickers receive only their approved member summary through Forms. Return `200 {items:Member[],nextCursor}` ordered by normalized display name and ID. Cache by membership-policy revision. Test role filter, duplicate names, eligibility and revoked membership.

### members.get

**Route:** `GET /v2/app/members/{membershipId}`

Current member may read a limited same-workspace profile when reached from an authorized user reference; management fields/actions require lead. Return `200 Member` with effective capabilities and stable ETag. Email is omitted unless explicitly required and authorized. Unauthorized/nonexistent ID returns `404`. Test viewer/lead/self variants and policy-dependent response tags.

### members.update

**Route:** `PATCH /v2/app/members/{membershipId}`

Body `{workspaceDisplayNameOverride:string|null}` implements the designed lead rename dialog. Nonnull values are trimmed 1–80 characters; null clears the override and restores the current Profile name. Lead with `members:manage`, current target ETag and idempotency required; self global rename uses `profile.update`. This is a workspace display label, not a provider-profile mutation. Return `200 Member`. `422` invalid name, `404` out of scope, `412` revision conflict. Test precedence, clearing override, target ownership and no role mutation through this route.

### members.promote

**Route:** `POST /v2/app/members/promotions`

Body `{members:[{membershipId,etag}]}` with 1–100 unique IDs. Lead with `members:manage`, recent authentication and idempotency. Each target must still be an active analyst; compare all target versions in one transaction. Return `200 {promotedIds,membershipRevision}`; no partial batch success. `409 eligibility_changed` or `412 revision_conflict` returns safe target error identifiers. Durable restrictive/privilege-change authorization handling follows the auth architecture. Test concurrent promotion/removal, duplicate IDs, self/lead selection and atomic rollback.

### members.remove

**Route:** `DELETE /v2/app/members/{membershipId}`

Lead with `members:manage`, recent authentication, target If-Match and idempotency; no body. Return `204` only after membership access is disabled, the restrictive authorization fence/current policy is visible, and invalidation/revocation work is durable, following the auth protocol. `409 last_lead` prevents orphaning. This removes current-workspace membership, not another user's global account. Preserve historical author references and remove future assignment eligibility; existing assignments show unavailable assignee until reassigned. Test last-lead races, target session scope, shared-source caches and attribution.

### apiKeys.list

**Route:** `GET /v2/app/api-keys`

Lead with `api_keys:manage`; common cursor/limit, active keys by createdAt descending. Return list of `ApiKey` plus delayed usage summary. No secret, token hash or complete credential appears. Cache privately with a short usage freshness window; list ETag is not the canonical key edit validator. Test never-used keys, large counters and cross-workspace isolation.

### apiKeys.get

**Route:** `GET /v2/app/api-keys/{keyId}`

Same policy, returns canonical `ApiKey` with stable ETag excluding usage counters. Revoked keys remain readable to management for the retention period with `revokedAt`, then `404`. This endpoint never reveals a key secret. Test stable ETag despite traffic and absence of secret material.

### apiKeys.create

**Route:** `POST /v2/app/api-keys`

Body `{name}`; lead, recent auth and idempotency. Return `201 {key:ApiKey,secret}` once with `Cache-Control:no-store`. Generate at least 256 random bits, retain only a keyed hash for authentication, and use an identifying nonsecret prefix. Scope is fixed `workspace_read`; no privileged app session access. Public API enforcement must support that scope before this feature is enabled; public resource routes are outside this spec.

**Secret delivery exception:** the idempotency receipt stores the created key ID but never the secret. A retry after a completed creation returns `409 secret_delivery_unavailable` with an authorized `createdResourceId`; the UI offers revoke/recreate. It must not generate a second key or pretend the secret is recoverable. Test lost response, concurrent duplicate request, no analytics/log/cache persistence and key scope enforcement.

### apiKeys.rename

**Route:** `PATCH /v2/app/api-keys/{keyId}`

Body `{name}`; lead, If-Match from canonical key detail and idempotency. Return `200 ApiKey`; secret and permissions remain unchanged. `409 key_revoked`, `422 invalid_name`, `412 revision_conflict`. Invalidate key list/detail. Test usage updates do not produce false conflicts.

### apiKeys.revokeMany

**Route:** `POST /v2/app/api-keys/revocations`

Body `{keyIds:string[]}` with 1–100 unique authorized IDs; lead, recent auth, idempotency. Return `200 {revokedIds,alreadyRevokedIds,authorizationRevision}`. Monotonic revocation is an If-Match exception; only the explicitly confirmed IDs are affected. All ownership checks happen before a batch transaction; unknown/out-of-scope target returns generic `404` and no partial revocation. Enforce the auth-cache revocation bound. Test mixed already-revoked keys, concurrent use and cache failure.

### contact.create

**Route:** `POST /v2/app/contact`

Body `{subject,message}`: trimmed subject 1–120 characters, message 1–280; plain text. Authenticated member, idempotency; proposed maximum five accepted requests/hour/user. Return `202 {contactId,status:"accepted"}` once the message and delivery outbox are durable. Server attaches authorized account/workspace context, not arbitrary recipient fields. Do not expose a send-to-any-address proxy. Content is private and excluded from request-body logs/analytics. Test duplicate submit, delivery retry, Unicode boundaries, rate limit and no external send before explicit user submission.
