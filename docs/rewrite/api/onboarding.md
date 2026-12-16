# Onboarding and team registration API

**Base:** `/v2/app/onboarding`. These proposed contracts support the [current mobile onboarding flows](../pages/auth-and-onboarding.md); existing legacy endpoints and Collection remain unchanged during coexistence. [Auth](auth.md), [common conventions](conventions.md), and [profile/preferences](settings-and-administration.md) are canonical. Auth0 handles credentials, signup, email-login verification/recovery and identity proof; there is no Lovat password endpoint.

## State, eligibility and schemas

Every operation except the explicitly token-authorized link confirmation requires a valid app session, including accounts with no membership. Require a confirmed display name for joining/registering/skipping, and a sufficiently verified/fresh provider identity for a team claim (recent-auth per auth architecture). These are narrow account-level operations, not an admin exception to shared-data writes. Reject supplied role/workspace owner/user ID. A session with active membership cannot use these operations to silently switch team, remove membership or gain another role; membership switching/transfer UI is not authorized. Recheck current state before every write and idempotency receipt. Return `403 account_ineligible` for prohibited account-state transitions.

```ts
type RegistrationState = "unregistered" | "registered" | "pendingOwn" | "pendingOther";
type OnboardingTeam = {
  teamId: string;
  teamNumber: number;
  name: string;
  registrationState: RegistrationState;
};
type ClaimStatus =
  | "pendingEmail" | "pendingApproval" | "approved"
  | "expired" | "rejected" | "canceled";
type TeamClaim = {
  claimId: string;
  team: OnboardingTeam;
  status: ClaimStatus;
  maskedContactEmail: string;
  expiresAt: string;
  resendAfter: string | null;
  revision: string;
  updatedAt: string;
};
type JoinResult = {
  workspaceId: string;
  membershipId: string;
  role: "member" | "admin"; // server-resolved; admin only for already-active legacy membership or verified first registration
  next: "sourceIntroRequired" | "ready";
};
```

The bootstrap state determines the next step after a completed mutation. `membershipRequired` includes new users without a recorded team decision, `verificationRequired` indicates an active foreground claim, and `ready` can represent an explicit no-team choice (workspace and role null). A previously skipped user may open team discovery voluntarily; pending claim after Continue later remains separately discoverable by its owner. New active membership gets the source introduction only if it has not been completed for that membership. Existing completed profiles/memberships are migrated as complete. Pending/failed states never grant admin. The claim status is account-owner-only; do not expose private contact email, approval evidence, or applicant identity in team search.

All responses are `Cache-Control: no-store`; editable claim DTOs additionally carry stable strong ETags based on durable revision. Account-level operations derive principal from the binding, not active workspace; query cursors are principal-bound. All mutations are online, have an `Idempotency-Key` except the token-consumption verification operation, and require `If-Match` when modifying a current claim. Keep receipts free of codes/tokens/contact addresses. Hash sensitive request inputs using a versioned keyed digest where needed for idempotency; no plaintext code/token in receipt, logs or telemetry. Rate-limit by account and team/contact plus a separately tuned IP limit (competition users share IPs); `429` includes Retry-After. Existing team codes remain compatible through a narrowly scoped adapter; do not expose or rotate them incidentally, and plan migration of secret storage separately.

### onboarding.teams.search

- Method/path: `GET /v2/app/onboarding/teams`.
- Consumer: Find your team; authenticated self without active membership or resuming pending claim.
- Query: required `q` 1–80 trimmed characters (number or nickname), common cursor/limit, maximum 50. Exact team number first, then number/name relevance with stable ID tiebreaker; search known competition catalog only.
- Success: `200 {items:OnboardingTeam[],nextCursor:string|null}`. Only catalog identity and registration status; no workspace secrets, contacts, applicant identities or team code.
- Errors: `400 invalid_request`, `403 account_ineligible`, `429 rate_limited`, `503 catalog_unavailable`. Empty query result is successful empty list.
- Consistency/cache: use bounded cached public competition catalog internally; revalidate live registration status at mutation. Private response no-store.
- Acceptance: search/pagination, exact number, pendingOwn vs pendingOther redaction, obsolete queries, previously skipped account, state changes between search and selection.

### onboarding.join

- Method/path: `POST /v2/app/onboarding/join`.
- Authorization: own eligible verified session, confirmed name; no current other workspace. An existing same-team membership is eligible for idempotent read of its actual role.
- Request: `{teamId:string,code:string}`; 1–64 characters after trim; normalize legacy uppercase alphanumeric format in adapter. No URL code, no role field. Idempotency key.
- Success: `200 JoinResult`; new membership exactly member; already-member preserves current role. Initialize new membership preferences only when absent and publish authorization revision before response. Caller refreshes bootstrap.
- Errors: `403 invalid_team_code` generic for invalid/unknown code; `409 team_not_joinable|membership_conflict`, `429 rate_limited`, `503 authorization_state_unavailable`. Never disclose valid code or foreign membership.
- Consistency: lock team mapping/membership, verify currently approved registration and code, atomically join and persist transition/receipt. Idempotency never bypasses current revocation. No-store.
- Acceptance: correct/incorrect code, case/paste, same-code concurrent join, preserve existing admin, reject role injection, approved vs pending, removed membership and replay, throttling.

### onboarding.requestCode

- Method/path: `POST /v2/app/onboarding/code-requests`.
- Authorization: own eligible session, confirmed name.
- Request: `{teamId:string}`, idempotency key. No caller-supplied recipient or code.
- Success: `202 {status:"accepted"}` for eligible/unavailable contacts alike; send existing code guidance via outbox only to current verified team contact under policy. No code/address returned.
- Errors: `400 invalid_request`, `403 account_ineligible`, `429 rate_limited`. Use equivalent public outcome for absent/unavailable contact and do not leak delivery status.
- Consistency: bounded per-user/team/contact requests; dedupe acceptance and delivery, recheck contact/team eligibility before send. No-store.
- Acceptance: no arbitrary recipient, unapproved team, email enumeration, retries, contact changes, delivery failure not reported as sent to caller.

### onboarding.skipTeam

- Method/path: `POST /v2/app/onboarding/skip-team`.
- Authorization: own confirmed-profile session with no active membership.
- Request: empty object, idempotency key.
- Success: `200 {next:"ready",workspace:null,role:null,pendingClaimId:string|null}`. Record explicit decision; keep an existing pending claim available for owner to resume. Do not create workspace or membership/preferences.
- Errors: `409 membership_conflict` if active membership appeared, `403 account_ineligible`, common dependency errors.
- Consistency: server-owned transition, checked against latest account state; no-store. Approval after skipping can establish membership only under the original verified claim, and bootstrap then requires source intro.
- Acceptance: skip/restart, pending claim preserved, skip with concurrent join, no membership or private capability grant, later reentry.

### onboarding.claims.create

- Method/path: `POST /v2/app/onboarding/claims`.
- Authorization: own eligible confirmed profile, verified identity and recent auth; no active workspace; team known in catalog.
- Request: `{teamId:string,contactEmail:string}`; valid email max 254 characters, normalized domain and validated address, idempotency key. Team identity obtained from catalog, not user-entered role/team name.
- Success: `201 TeamClaim` status pendingEmail; ETag and Location to claim resource. Reserve one active claim per team with expiring lease (proposed 48 hours, bounded extensions); enqueue single verification link through outbox. Same-key replay returns safe receipt without another claim/email; no admin yet.
- Errors: `409 team_already_registered|claim_in_progress|account_claim_exists|idempotency_mismatch`, `422 invalid_contact_email`, `403 reauthentication_required|account_ineligible`, `429 rate_limited`, `503 registration_unavailable`.
- Consistency: unique team reservation and at most one pending claim per account; serialize with legacy registration/finalization or keep v2 registration disabled until one writer owns mapping. Expiration/cancel releases reservation; review/abuse recovery prevents squatting. Verification tokens 256 random bits stored as keyed digest, single-use, tied to claim/email/version, initial link expiry 24 hours or earlier claim expiry. Delivery is asynchronous and does not imply verified/approved. No-store.
- Acceptance: concurrent claims (including legacy), existing team, malicious email, expired reservation, retries/outbox failure, no role/capability before approval.

### onboarding.claims.get

- Method/path: `GET /v2/app/onboarding/claims/{claimId}`.
- Authorization: claim owner only, even after membership activation; foreign/missing ID uniform 404.
- Request: path ID, no body.
- Success: `200 TeamClaim` with stable ETag and status from authoritative state. May return own completed/expired claim within retention period; never token or review evidence.
- Errors: `404 resource_not_found`, `503 registration_unavailable`.
- Consistency/cache: no-store; bounded manual refresh, app-resume refresh and polling (proposed 10 seconds while visible, stop on terminal state); do not mark approved on client. ETag used for write preconditions, not public caching.
- Acceptance: separate device verification, claim ownership, pending approval, expiry/reject, stale client status and completion.

### onboarding.claims.resend

- Method/path: `POST /v2/app/onboarding/claims/{claimId}/resend`.
- Authorization: own pendingEmail claim; online current verified session.
- Request: empty body, idempotency key and If-Match current claim revision.
- Success: `202 TeamClaim` with updated revision/resendAfter; issue replacement verification token and invalidate previous token. Proposed minimum 120 seconds between accepted sends, bounded daily per claim/contact, never extend indefinitely.
- Errors: `404 resource_not_found`, `409 invalid_claim_state`, `410 claim_expired`, `412 revision_conflict`, `429 rate_limited`.
- Consistency: update revision/token digest and outbox atomically; obsolete email queued before resend cannot verify. No-store.
- Acceptance: concurrent resend and verification, cooldown, replay, lost email, expiry, no duplicate delivery.

### onboarding.claims.verify

- Method/path: `POST /v2/app/onboarding/claims/{claimId}/verify`.
- Authorization: one-time email verification token bound to claim/address/revision, not app session; no membership capability from token. Existing verification landing displays explicit confirm before POST. A link GET is inert and never verifies; keep token out of request logs/referrers/history where supported. No OAuth/session credentials exposed to landing.
- Request: `{token:string}` opaque high-entropy token, maximum 512 characters; no role/address/team override. Single-use consumption replaces generic idempotency key/If-Match.
- Success: `200 {status:"email_verified"}`; consumes proof, moves to pendingApproval or finalizes only if all independent approval conditions are met. Never return workspace ID, session binding, role or private claim state to a token-only caller.
- Errors: generic `400 invalid_verification` or `410 verification_expired`, `429 rate_limited`, `503 registration_unavailable`; stale/replayed token cannot mutate. Owner can inspect current state using claims.get even if token replay fails.
- Consistency: transactional compare token digest, claim/address/version/expiry/state and consume exactly once. Final approval is an internal trusted review/policy operation, not a public app endpoint: require authoritative claim evidence beyond arbitrary address control, atomic unique mapping/first admin membership/preferences plus auth revision publication. Recheck legacy approval gate and authoritative workspace writer. No-store.
- Acceptance: cross-claim/address mismatch, replay, email scanners, separate-device confirmation, expired/resend/cancel races, arbitrary email cannot grant Admin, approval and account race.

### onboarding.claims.cancel

- Method/path: `DELETE /v2/app/onboarding/claims/{claimId}`.
- Authorization: own pending claim; current verified session, no active team claim approval.
- Request: idempotency key and If-Match, no body.
- Success: `200 {status:"canceled"}`; invalidate all tokens and release pending reservation; confirmed identity and no-team decision retained.
- Errors: `404 resource_not_found`, `409 claim_already_approved|invalid_claim_state`, `412 revision_conflict`.
- Consistency: atomic with approval/resend; cannot cancel/delete active workspace or revoke granted membership. Reenter create after cancellation to change contact address. No-store.
- Acceptance: cancellation during verification/approval, idempotent retries, token invalidation, new claim, no active workspace deletion.

### onboarding.complete

- Method/path: `POST /v2/app/onboarding/complete`.
- Authorization: own valid active membership; confirmed name, source-intro state, current authorization.
- Request: empty object, idempotency key; no source rules in body.
- Success: `200 {next:"ready"}`; persist source-intro completion for this membership. Already complete is a no-op.
- Errors: `403 account_ineligible`, `409 membership_conflict`, `503 source_preferences_unavailable`.
- Consistency: validate existing preferences, do not write defaults over migrated/edited selections; completion and receipt atomic, bootstrap sees new state. No-store.
- Acceptance: repeat/restart across devices, existing legacy completed user, custom selections preserved, INCLUDE-empty unchanged, stale/revoked membership, no-team choice cannot create settings.

## Verification boundary

Registration approval, token delivery and migration are service/worker responsibilities, not public admin app endpoints. Approve only through a separately authorized trusted internal review process with an audit record; never promote via a client field or arbitrary email verification. Confirm real legacy approval settings before enabling this path. Preserve the public/Collection and v1 flows; compare compatibility, then choose a single team-registration writer. No code/token or full contact address in PostHog. Page traces cover AUTH-001–012 in [testing](../quality/testing.md).
