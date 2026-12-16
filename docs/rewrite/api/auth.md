# Authentication and session API

These operations support the [current login/onboarding flow](../pages/auth-and-onboarding.md) and app entry/exit. They do not authorize adding a Sessions page. The [authentication architecture](../architecture/auth-and-permissions.md) defines the proposed native/Auth0 integration gate; [common conventions](conventions.md) apply throughout. All auth responses use `Cache-Control: no-store`; none is publicly cacheable.

## Shared DTOs

```ts
type AccountState = "profileRequired" | "membershipRequired" | "verificationRequired" | "sourceIntroRequired" | "ready";

type Installation = {
  id: string; // random installation ID, 16–128 characters; metadata, not proof
  platform: "ios" | "android" | "web" | "windows" | "macos" | "linux";
  appVersion: string; // 1–40 characters
  label?: string; // 1–80 characters, plain text
};
type SessionSummary = {
  id: string;
  installation: Installation;
  createdAt: string;
  authenticatedAt: string; // validated ID-token auth_time; unchanged by refresh/activity
  lastSeenAt: string;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
  current: boolean;
  status: "active" | "revoked" | "expired";
};
type RevocationResult = {
  localRevoked: true;
  providerRevocation: "complete" | "pending" | "unsupported";
};
```

No DTO contains a refresh token, token hash, raw IP address, Auth0 Management API credential, or another user's session. Installation labels are untrusted presentation text. Platform enumeration supports future clients without expanding mobile design scope.

### auth.createChallenge

- Method/path: `POST /v2/app/auth/challenges`.
- Consumer/purpose: native auth adapter immediately before new-session authentication.
- Authorization: anonymous; exact Origin allowlist for browsers and pre-auth abuse controls.
- Request: `{clientId: string, installationId: string}`; client ID must be configured for this environment, installation ID 16–128 characters. No identity/email lookup.
- Success: `201`, `{challengeId: string, nonce: string, expiresAt: string}`. Nonce has at least 256 random bits; expires after five minutes.
- Errors: `400 invalid_client`, `429 rate_limited`, `503 auth_unavailable`.
- Consistency: disposable PostgreSQL challenge row; rate-limit before allocating it. No idempotency requirement. Creating two challenges creates no account or session. Single-use consumption and session creation share one database transaction at registration.
- Cache: no-store; never place nonce in logs or analytics.
- Acceptance: rate-limit floods, expiry, cross-client reuse, and shared-IP legitimate devices. Initial limit is five challenges/minute/installation plus a separately tuned IP ceiling.

### auth.registerSession

- Method/path: `POST /v2/app/auth/sessions`.
- Consumer/purpose: finish the challenge-bound login and create the app session binding.
- Authorization: valid Auth0 access JWT; `X-Lovat-Session` is not yet required. Exact challenge/client/subject checks from the architecture are mandatory.
- Request: `Idempotency-Key`; `{challengeId: string, idToken: string, installation: Installation}`. Body limit 32 KiB. ID token is accepted only here as an identity proof, not as a bearer credential for app data.
- Success: first delivery is `201`, `{session: SessionSummary, sessionToken: string, credentialDelivery: "issued", next: AccountState}`. `Location` identifies the created session collection member. `next` is the server-derived onboarding state described below; fetch bootstrap after secure credential persistence.
- Errors: `401 invalid_authentication_proof`, `401 authentication_not_fresh`, `409 challenge_consumed`, `410 challenge_expired`, `409 idempotency_mismatch`, `503 authorization_state_unavailable`.
- Consistency: consume challenge, provision the identity projection, and create session once. Publish shared authorization state before accepting normal requests. Keep a nonsecret seven-day receipt. Same-key replay returns `200`, `{session, sessionToken:null, credentialDelivery:"unavailable_on_replay", next}` with `Idempotency-Replayed:true`; it never reissues a secret or creates another session. This explicitly overrides generic identical-response replay. If the original binding was not securely saved, complete a fresh challenge/login and revoke the abandoned session using the new authorized session. No encrypted secret receipt or credential-reveal endpoint is introduced.
- Cache: no-store. Subsequent calls send both the access JWT and returned binding secret.
- Acceptance: lost-response retry, parallel redemption, mismatched ID/access token subject/client, absent nonce/auth_time, rotated provider credentials, and secure-storage failure. A binding write failure on-device must not lead to an apparently logged-in UI.

### auth.getBootstrap

- Method/path: `GET /v2/app/auth/bootstrap`.
- Consumer/purpose: app shell after login, unlock, or reconnection; one bounded call establishes authorized context.
- Authorization: valid JWT and session binding. A session without active membership returns a limited account state and no private workspace data. It may be ready after an explicit skip; role and workspace are null.
- Request: no body; optional `clientSchemaVersion: integer` query, initially exactly `2`.
- Success: `200`, the following data shape:

```ts
{
  user: { id: string; displayName: string | null; emailVerified: boolean; displayNameConfirmed: boolean };
  accountState: AccountState;
  onboarding: { teamChoice: "undecided" | "skipped" | "joined"; pendingClaimId: string | null; sourceIntroCompleted: boolean };
  session: SessionSummary;
  workspace: null | { id: string; name: string; teamNumber: number | null };
  role: "member" | "admin" | null;
  capabilities: string[];
  authorizationRevision: string;
  preferences: null | {
    season: number;
    currentEventId: string | null;
    teamSourceRule: { mode: "INCLUDE" | "EXCLUDE"; items: number[] };
    tournamentSourceRule: { mode: "INCLUDE" | "EXCLUDE"; items: string[] };
    revision: string;
    updatedAt: string;
  };
  serverTime: string;
}
```

- Errors: `401 session_revoked|session_expired`, `409 client_update_required`, `503 authorization_state_unavailable|source_preferences_unavailable`.
- Consistency: preferences use the canonical `/preferences` representation: both saved rules retain `{mode,items}`. `EXCLUDE` with `[]` means all authorized sources in scope; `INCLUDE` with `[]` means none. Null is never an all-mode rule. The entire preferences value is null only when there is no active workspace; it never loads the prior workspace’s settings. Resolve numeric source team numbers and tournament keys to authorized workspace/event IDs using the [legacy mapping](../architecture/legacy-compatibility.md). Resolved analytical arrays are separate from saved rules, not an alternative preference store. Emit only `admin|member` roles, with the existing legacy enums mapped at the boundary; derive current capabilities server-side from the [fixed role policy](../architecture/auth-and-permissions.md#roles-and-capability-policy). Session last-seen is coalesced, not a SQL write per request. No routine Auth0 `/userinfo` or user upsert.
- Cache: HTTP no-store. Internal authorized user/policy/preference projections may be cached under current revisions; serverTime is generated for this uncached response.
- Acceptance: missing membership, exact old-to-new role mapping, admin-to-member changes between launches, immediate read-only capability restoration, unknown role denial, source withdrawal, all four mode/empty-populated rule cases, stale local preferences, corrupt rules failing closed, and zero-SQL warm bootstrap when all projections are coherent.

### Bootstrap onboarding state semantics

Compute account state from durable profile confirmation, active membership, owned pending claim, explicit no-team choice and source-intro completion. Precedence: unconfirmed name → profileRequired; active membership with incomplete introduction → sourceIntroRequired; active membership with complete introduction → ready; otherwise explicit skip → ready (pending claim may still exist); active foreground pending claim → verificationRequired; otherwise → membershipRequired. A new active membership supersedes a previous skip; approval cannot rely on a client-supplied flag. Return only the caller's pending claim ID, never verification token or contact. A provider-seeded name can be shown before confirmation; existing valid legacy usernames are marked confirmed and existing completed memberships/intros migrated as complete. Until an active workspace exists, preferences remain null and workspace-bound operations are denied. The [onboarding API](onboarding.md) performs explicit online transitions. No-team public-only access requires an explicit resource policy, never a fabricated membership.

### auth.listSessions

- Method/path: `GET /v2/app/auth/sessions`.
- Consumer/purpose: backend session-management capability; no dedicated page is in this design scope.
- Authorization: own user only, independent of admin/member role.
- Request: common cursor/limit, maximum 50; `status?: "active" | "all"`, default active.
- Success: `200`, `{items: SessionSummary[], nextCursor: string|null}` ordered by lastSeenAt descending, ID as tiebreaker. No precise location or browsing history.
- Errors: common auth/pagination problems.
- Consistency: last-seen may lag by up to 60 seconds; revocation status cannot lag after acknowledged local revocation.
- Cache: no-store; no GET ETag needed for device metadata.
- Acceptance: cross-user access, cursor ownership, revoked/current markers, and bounded response size.

### auth.revokeSession

- Method/path: `DELETE /v2/app/auth/sessions/{sessionId}`.
- Consumer/purpose: revoke one own session through an authorized session-management caller.
- Authorization: own user; foreign IDs return 404.
- Request: opaque path ID and `Idempotency-Key`; no body. No `If-Match`: revocation is monotonic and must not fail because lastSeenAt changed.
- Success: `200`, `RevocationResult`. Local revocation fence is visible before acknowledgement; provider completion may follow.
- Errors: `404 resource_not_found`, `409 idempotency_mismatch`, `503 authorization_state_unavailable`.
- Consistency: durable revocation/audit/outbox; replay from a still-authorized session returns the same result. Revoking the caller's current session makes subsequent authenticated retries return `401 session_revoked`, which the client treats as signed out.
- Cache: no-store; invalidate all session authorization state immediately through the restrictive-change protocol.
- Acceptance: active request racing revocation, provider failure, current-session revoke, duplicate action, and attempts to revoke another user's device.

### auth.revokeOtherSessions

- Method/path: `POST /v2/app/auth/sessions/revoke-others`.
- Consumer/purpose: own-account session control; backend only until a design exists.
- Authorization: own current valid session; no role-based cross-user access.
- Request: `Idempotency-Key`; empty object. No precondition because the operation monotonically revokes the user's other sessions existing at its transaction boundary.
- Success: `200`, `{revokedCount: integer, providerRevocation: "complete"|"pending"|"unsupported"}`; current binding remains active.
- Errors: common auth/idempotency/dependency problems.
- Consistency: transaction captures target IDs and revokes that set; replay does not accidentally revoke sessions established after the original operation. Authorization fencing precedes acknowledgement.
- Cache: no-store.
- Acceptance: concurrent new login, simultaneous revoke requests, and current-session preservation.

### auth.logout

- Method/path: `POST /v2/app/auth/logout`.
- Consumer/purpose: current app sign-out action.
- Authorization: current valid session. A request with already-revoked credentials may return 401; clearing local credentials remains correct.
- Request: `Idempotency-Key`; `{providerLogout: boolean}`, default true. No credential or redirect URL in the body.
- Success: `200`, `RevocationResult`. The native adapter separately completes a supported provider logout flow when requested; the API does not accept arbitrary redirect destinations.
- Errors: `503 authorization_state_unavailable` means remote revocation was not confirmed. The app may still clear local credentials and records that it did not confirm remote sign-out; it must not show a false remote success.
- Consistency: current binding is revoked durably; no If-Match needed. Local sign-out always clears credentials and visible caches without waiting for the network; unsent drafts follow the existing discard-confirmation policy. Online sign-out separately confirms remote revocation. An offline local sign-out cannot assert it. See [offline behavior](../architecture/offline-and-sync.md).
- Cache: no-store.
- Acceptance: provider offline, API offline, duplicate logout, multiple accounts on one installation, and no continued background sync after local sign-out.
