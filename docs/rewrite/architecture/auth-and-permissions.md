# Authentication, sessions, and permissions

Status: proposed server contract. Session support is a backend requirement; this draft adds no undesigned login, onboarding, or Sessions page. Existing authentication entry points integrate with this service when their native adapter is implemented.

## Keep Auth0; remove routine identity-provider work

The existing [authentication middleware](../../../apps/server/src/lib/middleware/requireAuth.ts) verifies Auth0 JWTs but also calls `/userinfo` and upserts a user during ordinary authenticated requests. Its API-key path updates a database record per request. Those are observed costs in the current implementation, not requirements of the new API.

The proposed API validates access JWTs locally using `jose`, pinned issuer, audience `https://api.lovat.app`, allowed algorithms, and an allowlist of application client IDs. Validate signature, issuer, audience, expiry, not-before, subject, and authorized client; never merely decode. Cache JWKS with bounded refresh and single-flight unknown-key lookup. A known valid key may continue verifying tokens during a provider outage within the configured key-cache policy. An unknown key or unverifiable token is denied. Profile creation/refresh happens during session registration, explicit profile changes, or trusted identity events, not every read.

Identity refresh updates provider-owned email, verification, and provider avatar metadata from validated claims. Provider display name seeds the local `Profile.displayName` only when the user is first provisioned; later login or reauthentication must not overwrite a user-edited Lovat name. Keep provider metadata separate from editable local profile values and workspace display-name overrides. Match identities by issuer/subject, never silently merge accounts because their email addresses happen to match.

Auth0 remains responsible for Google/social identity, login, access-token issuance, and rotating refresh tokens. Native apps use Authorization Code with PKCE through an approved native/system authentication surface. A social-provider login cannot be promised entirely inside the app's own embedded webview. The native integration spike must verify the least disruptive supported flow without inventing a new login design. See [Auth0 PKCE](https://auth0.com/docs/get-started/authentication-and-authorization-flow/authorization-code-flow-with-pkce) and [refresh-token rotation](https://auth0.com/docs/secure/tokens/refresh-tokens/refresh-token-rotation).

## Proposed application session binding

An access JWT alone remains usable until its expiry; local JWT verification cannot discover every remote logout. Introduce a thin application-session registry to make Lovat session revocation enforceable on every app request. It is not a second identity provider and does not issue replacement OAuth refresh tokens.

Each installation obtains a random 256-bit session binding secret. Routine requests carry the Auth0 access JWT and `X-Lovat-Session`. The server stores only an HMAC digest of the binding secret, using a versioned server key, and associates it with the verified issuer/subject/client, user, active workspace, session revision, and expiry. Both credentials must describe the same identity and client. A client-supplied session ID or installation ID is never sufficient proof. Keep the digest-key version with the row and retain verification keys through their sessions' lifetime or explicitly revoke those sessions during rotation.

**Integration gate:** this registration flow is a proposed adapter contract, not a claim that the current native SDK already implements it. Prove Auth0 nonce, `auth_time`, PKCE callback, refresh, and secure-storage behavior on iOS and Android before implementation is accepted. Auth0 session fields are flow-dependent; this design does not assume every access token contains `sid` or that the tenant has enterprise session APIs. The [Post Login event reference](https://auth0.com/docs/actions/reference/post-login/post-login-event-object) and [session-context limitation](https://support.auth0.com/center/s/article/Empty-Session-Object-in-Post-Login-Actions-Event) describe that variability.

Registration proceeds as follows:

1. Request a five-minute one-use server challenge. The native adapter passes its nonce through Auth0's PKCE authorization request and requests fresh authentication using supported `max_age` behavior.
2. Complete Auth0 authorization, then send the challenge ID, ID token, and installation metadata to session registration with the access JWT. The ID token is used only as a nonce-bound authentication proof at this endpoint; it never authorizes data routes.
3. Verify both tokens, matching issuer/subject/client, ID-token audience and nonce, token times, fresh `auth_time` no earlier than challenge creation minus 30 seconds of clock allowance, and `at_hash` when supplied. A refreshed token lacking the required nonce/fresh authentication proof cannot register another session.
4. Consume the challenge and create the session atomically, storing `authenticatedAt` from the validated ID-token `auth_time`; create or refresh the local identity projection once, and return the binding secret exactly through the protected response. Enforce one principal per challenge. A consumed challenge cannot register another installation.
5. Persist the binding and Auth0 refresh credential in OS secure storage; keep access tokens in memory where practical. Exclude these from database exports, logs, backups intended for sharing, PostHog, crash attachments, and sync payloads.

A registration receipt contains only session metadata, not the binding secret. Same-key retries return that metadata with an explicit credential-unavailable-on-replay result; they cannot create a duplicate session or recover its secret. If the app did not securely save the original binding, obtain a new challenge and authenticate again. The newly authorized session can revoke the abandoned session. This is a deliberate exception to replaying an identical create response and avoids encrypted credential-receipt infrastructure. The implementation must test whether the selected SDK can supply the server nonce and verified `auth_time`. If not, revise this adapter decision explicitly before shipping; do not weaken registration to “any existing JWT may create a new session.”

The native auth adapter **must** serialize refresh operations and atomically replace rotated refresh credentials, using SDK facilities where verified. This is an acceptance requirement, not an assumption about every SDK or Tauri bridge. The app preserves the Lovat binding through refresh and process restarts. It does not call a Lovat `/refresh` endpoint. A new device or restored app lacking its binding requires sign-in; restoring a SQLite database is not restoring authorization. Initial Lovat session limits are 30 days idle and 90 days absolute, capped by any stricter identity policy. Expired OAuth credentials can leave permitted local data readable under the offline policy, but cannot authorize remote writes. Logout clears local credentials and locks or removes that account's private local partition according to the client data policy.

Operations marked recent-auth require `authenticatedAt` within five minutes unless their contract states a stricter bound. Refreshing an access JWT, reading a page, or updating `lastSeenAt` never advances this timestamp. When stale, use the existing native authentication boundary with a fresh challenge/login, securely install the resulting new binding, then retire the prior session for that installation. Preserve the same user/workspace draft partition. Do not add a new reauthentication page or treat a silent token refresh as fresh identity proof.

## Roles and capability policy

The database currently defines `ANALYST` and `SCOUTING_LEAD` ([schema](../../../packages/db/prisma/schema.prisma)). Wire labels are `analyst` and `lead`; no broad new administrator role is implied. Introduce `WorkspaceMembership` explicitly instead of treating a competition team number as a sufficient authorization boundary.

| Capability | Default analyst | Default lead | Additional restriction |
| --- | --- | --- | --- |
| `teams:read`, `events:read`, `matches:read`, `reports:read` | Yes | Yes | Effective workspace/source visibility. |
| `forms:read` | Yes | Yes | Authorized form and response scopes. |
| `forms:manage`, `responses:manage` | No | Yes | Owning workspace; correction/void preserves audit provenance. |
| `reports:flag` | Yes | Yes | User-owned annotation on a visible report. |
| `reports:manage` | No | Yes | Own-workspace note corrections; no editing another source's report. |
| Personal favorites/preferences | Own only | Own only | Principal identity; role does not grant another user's preferences. |
| Session list/revoke | Own only | Own only | Lead status does not reveal other people's devices. |
| `picklists:create`, `picklists:share` | Own resources | Own resources | Sharing additionally requires source-sharing eligibility; private resources remain owner-only. |
| `picklists:manage` | Own resources | Own or authorized workspace-shared resources | A lead cannot read/edit another user's private list merely through role. |
| `strategy:read`, `strategy:write` | Workspace plans; own quick boards | Workspace plans; own quick boards | Private quick boards remain creator-only; plan writes verify current participant revision. |
| `exports:create` | Authorized Forms/Picklist resource export | Same plus general workspace data export | The generic export operation separately requires lead; capability never broadens source access. |
| `workspace:manage`, `members:manage`, `api_keys:manage` | No | Current workspace | Recent-auth and restrictive-change protocol where specified; never global identity administration. |

Capabilities are derived from current membership, resource ownership, sharing, and source grants. JWT claims are identity evidence, not the latest workspace policy. A source filter is an intersection with authorized grants, never a permission request. Team history/public results can be public-origin data while private annotations remain scoped. Build projections and cache keys accordingly; do not fetch unrestricted rows then filter after serialization.

Member-name management is also scoped: a lead may set or clear `workspaceDisplayNameOverride` for an authorized membership through the member contract, while a user's profile rename affects the global profile and only inheriting workspace projections. A name or alias is never an authorization identifier.

## Coherent authorization and revocation

Redis holds a session state plus a principal/workspace policy snapshot with revision, status, effective grants, and a freshness lease. Every protected request checks this shared state; initial implementation has no process-local positive authorization cache. A warm authorized response can therefore require zero PostgreSQL queries. It still performs JWT verification and Redis access. A missing/expired lease is rehydrated with one bounded, coalesced database read; it is not counted as the zero-SQL hit path.

The initial positive lease is at most five seconds, refreshed on demand from durable policy state. It bounds unexpected stale authorization if a writer bypasses the intended protocol. The normal restrictive-change protocol is stronger:

1. Persist a uniquely identified authorization-change intent.
2. Install a shared deny fence for affected sessions/principals/workspace using the intent ID. If the fence cannot be installed, do not accept a permission reduction as completed.
3. In a transaction, apply the restriction/revocation, increment authorization revision, and append outbox/audit records.
4. Replace shared state with the committed revision using compare-and-set against that intent. A stale event cannot clear a newer fence.
5. Acknowledge success only after the shared denial/new state is visible. Reconciliation resumes interrupted intents; fences never expire into automatic permission restoration.

Requests already authorized before a fence may be in flight. Recheck the authorization revision immediately before returning private data. Protected write transactions also verify and hold shared locks on their durable authorization-revision rows until commit; a restrictive transaction updates those same rows under an exclusive lock. This orders an accepted write before the restriction or rejects it against the changed policy, rather than relying on a non-atomic Redis check alone. This specifies an ordering boundary, not physically instantaneous revocation of bytes already sent. Never release a private cache body or `304` when the final authorization check is uncertain. Redis failure or expired authorization state requires an authoritative database path or `503 authorization_state_unavailable`; fail closed if neither is safe.

On local logout/revoke, block the Lovat binding first. Provider session/refresh-family revocation is a best-effort adapter capability, not a prerequisite for completing Lovat revocation. Retry provider work durably where that capability is supported. Its availability and grant-wide versus device-specific behavior are verified during the auth spike. The response distinguishes `localRevoked: true` from `providerRevocation: pending|complete|unsupported`; it never claims an Auth0/Google global logout that did not occur. A remaining Auth0 refresh token cannot bypass the blocked binding or create another session without the fresh challenge flow.

Offline devices cannot receive instantaneous revocation. The [offline policy](offline-and-sync.md) permits previously authorized private snapshots for up to seven days after the last successful online authorization, unless a revocation has been observed. That client access lease is separate from the five-second server authorization-state lease. Once revocation is observed, stop queued uploads and lock/purge the affected local private partition before applying newly fetched data. Data deliberately exported to another person cannot be remotely recalled. Do not present offline access as proof that the account remains authorized.

## Security acceptance

Test token substitution across issuer/client/subject, unknown keys, expiry/clock skew, ID-token misuse, nonce replay, refresh races, duplicate registration, missing secure-storage binding, revoked bindings with fresh JWTs, source withdrawal, role removal, Redis loss, and crash at every fence/transaction boundary. Prove no private response or `304` is served from an uncertain authorization state. Redact both credential headers at ingress, application logging, tracing, and error collection. Keep security audit metadata minimal and separate from product analytics.
