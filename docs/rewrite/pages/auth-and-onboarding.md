# Login and onboarding

**Status:** proposed flow for the current mobile onboarding designs, reviewed December 3, 2026. **Requirements:** AUTH-001–012. **Design references:** [Welcome](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5884-5608), [Sign In](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5882-7204), [Display name](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5882-7211), [Find team](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5882-7265), [Team code](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5882-7247), [Registration](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5882-7257), [Team email](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5882-7224), [Verification](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5882-7232), [Data introduction](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5882-7240). The proposed unified authentication composition replaces the email/password mock's client-owned form; design review remains required. Existing old Flutter behavior informs the contract; see [legacy evidence](../architecture/legacy-compatibility.md#onboarding-compatibility).

## Recommended flow

```mermaid
flowchart TD
  A[Native splash and secure session restoration] --> B{Session available?}
  B -->|No| C[Welcome: Google / Apple / Email]
  C --> D[Approved Auth0 authentication surface]
  D --> E[Register session and bootstrap]
  B -->|Yes| E2[Refresh if needed and bootstrap]
  E --> F{Server account state}
  E2 --> F
  F -->|Ready| H[Home or authorized return route]
  F -->|Profile required| G[Confirm display name]
  G --> I[Find your team]
  F -->|Membership required| I
  I --> J{Team registration status}
  J -->|Registered| K[Enter team code]
  K --> L[Join as Member]
  J -->|Unregistered| M[Confirm registration and team email]
  M --> N[Check inbox and pending approval]
  F -->|Verification required| N
  N -->|Verified and approved| O[Become Admin]
  N -->|Pending / continue later| P[Limited no-team Home]
  I -->|Skip| P
  L --> Q[Data source introduction]
  O --> Q
  F -->|Source intro required| Q
  Q --> H
  P -->|Join or resume later| I
```

The server is authoritative about identity, membership, role, pending registration, and the next required step. A returning user with an intact session bypasses Welcome. A returning authenticated account bypasses completed onboarding steps even on a new installation. Do not ask a user to decide whether a social identity is new or existing before authenticating. A temporary API/network failure must not reset onboarding or look like an invalid credential.

## 1. Welcome and authentication

Use the existing dark field artwork, Lovat Dashboard heading and Magnolia spacing. **Recommended change:** one entry screen with Continue with Google, Continue with Apple (where supported/required), and Continue with email. Use official provider button assets and branding; retain an accessible primary email action and links to the actual published Terms/Privacy pages. If two screens are retained, both sign-in and create-account entry actions must reach the same provider-resolution path. Do not ask for a Lovat username or team before authentication. The existing email/password frame is a visual reference only: prefer Auth0 Universal Login for email sign-in, registration and password reset rather than implementing a password-handling backend or native password storage. Existing Auth0 email/password accounts remain usable.

Use approved native/system authentication adapters, Authorization Code + PKCE, state, nonce and the challenge/session contract. Never display Google authorization in an embedded Tauri WebView. Prefer the supported platform-native or system authentication sheet; a secure external-browser return is a fallback, not a guaranteed zero-window promise. Prove actual iOS/Android integration before locking a native social exchange; do not invent unsupported token exchange or SDK APIs. Auth0 controls password recovery and provider consent. Cancellation returns to Welcome without losing UI state. Show provider-specific availability and retry. One authentication attempt at a time; ignore late callbacks from abandoned attempts. A verified identity with an existing Lovat account restores that account; provider email alone is never an account-link key. Link another identity only after proof of both accounts through supported Auth0 linking and explicit confirmation; until a supported linking UI is designed, use the existing support/recovery path rather than inventing a screen.

## 2. Display name

Show [the name screen](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5882-7211) for incomplete profiles. Prefill the provider's name when available, let the user edit it, and require confirmation once; use the local editable name thereafter. Name is display text, not a username login or unique identifier. Trim, normalize Unicode, validate 1–80 characters and preserve input on errors. Next saves through `profile.update` using the current profile ETag, then reloads bootstrap. A provider refresh never overwrites the confirmed name.

## 3. Find your team

Search competition team number or nickname with the existing search/list row component. Display number, name and a small registered/not registered/pending indicator from the server. Debounce by approximately 200 ms, paginate and cancel obsolete searches. Selecting a registered team opens code entry; selecting an unregistered team opens the registration confirmation; an in-progress registration belonging to the current user resumes verification, while another person's pending claim shows the existing standard pending notice with Back/Continue without a team and support guidance. Never reveal a registrant's identity or email to another caller.

The Skip action is explicitly **Continue without a team**. It saves the choice; it does not create a workspace or a fake Member role. A no-team user can use their own account, sessions, contact, team discovery and public-only features explicitly authorized by a resource contract. Workspace forms, scouting management, picklists, saved match strategy, private data and administration are unavailable. Do not enable existing workspace-scoped data endpoints by default merely because official data is mixed into their responses. The no-team Home uses the shared empty-state layout and Join a team action; review the no-event Home composition before release. Public-only analytical tools beyond explicitly approved contracts remain gated. Joining later opens this same finder from Home/Settings and preserves the existing account and confirmed name.

## 4. Join an existing team

Use the code-entry design with selected competition team displayed, accessible label, Submit and I don't have a team code. Support paste, trim and legacy code casing normalization, with a single loading action. Submit code in a protected POST body, never a URL/query, analytics property, log, or cache. The server verifies approved team status, invitation, current account eligibility and membership transaction. It grants **Member**, not a client-selected role; an existing active membership is returned without changing its role. Do not silently switch or remove an existing active team membership in this phase. Wrong code has a generic error, retry and rate-limit feedback. Missing code opens a standard confirmation/help sheet: ask a team admin or request that existing code guidance be sent only to the verified team contact; do not reveal the code or full address to the requester. If the selected team becomes unregistered or pending, refresh status and show the correct existing route.

## 5. Register a new team

Keep Register your team?, team contact email and Check your team's inbox compositions. Explain that an authorized team representative registers once. Confirm selected number/name, enter public team contact email, then request a verification link. Use Send verification link consistently rather than Send code when the actual message contains a link. The email is the team's contact email, distinct from the user's Auth0 login email.

A contact-email verification proves control of that inbox, not authority over any arbitrary team number. Use the existing registration/approval policy: require a verified team claim against an independently trusted contact or explicit Lovat review; where legacy full-registration policy requires additional evidence/website/approval, keep the claim pending and collect evidence through existing support/review processes rather than silently bypassing the policy or inventing a new mobile destination. The current feature-toggle value and exact review procedure must be validated before enabling real registrations. A pending claim confers no private workspace access or admin rights. Reserve at most one active claim per competition team, with bounded expiration and administrative recovery so an attacker cannot permanently squat a team number. Concurrent claims, legacy registrations and final approval serialize against the same unique team mapping; never create competing workspaces.

The inbox screen displays the caller's masked or own contact address, a resend countdown, Change email via Back/cancel/restart, and I've verified the email. Opening a verification link on another device is supported: an explicit confirmation consumes a single-use expiring token bound to the claim and address; a GET link scanner cannot approve it. Checking status fetches durable server state; a button press or deep link alone never grants privileges. Show pending email, pending team approval, expired/rejected and approved states within the same composition. Allow Continue later without discarding a pending claim; return to limited Home and reopen verification from the same team finder. Final approval atomically creates/activates the workspace, first Admin membership, initial preferences and authorization state; only a fresh bootstrap may unlock workspace routes. If another valid workspace already exists, route to Join instead. Cancel releases the pending claim where allowed; no deletion of an already approved team.

## 6. Source introduction and arrival

After membership is established, use the existing Customize your data composition. Suggested copy: “Lovat combines scouting data from available teams and tournaments. Choose which sources to include in Settings at any time.” The two defaults are `{mode:"EXCLUDE",items:[]}`, applied only to eligible authorized sources. Never override stored user preferences on sign-in or migration; the empty INCLUDE rule stays empty. Optional inline Team sources and Tournament sources rows reuse the existing Settings selectors; no new page needed. Got it completes the intro server-side. Route to Home with a valid saved current event if present, otherwise the no-active-event state and Choose tournament action. No-team users do not initialize private workspace preferences; skip the intro until a team is joined. The first draft may use the shared empty-state pattern while its full no-event composition awaits design review.

## Implementation and routing

Keep an account-level onboarding coordinator above the persistent dashboard dock. Suggested typed routes: `/auth/welcome`, `/onboarding/name`, `/onboarding/team`, `/onboarding/team/{teamId}/code`, `/onboarding/team/{teamId}/register`, `/onboarding/claims/{claimId}/verification`, `/onboarding/sources`. Team email is a step within registration, not a second domain resource. The dock is not mounted during initial setup; after completion, Join a team can be entered from Home or Settings and Back returns there. Use typed AuthProvider/SecureCredentials, a single session store and OnboardingRepository; don't embed API calls in button components. Keep nonsecret step/context drafts in a user-partitioned store. Store no passwords, join codes, verification tokens or provider credentials in route history, SQLite, logs or analytics. Account switch/logout clears local transient setup and callback state. Persist server-confirmed progress (including a deliberate skip), not the current screen index as authority. On resume, use current bootstrap and claim status; do not replay old registration, link, or role changes. Current operations are online-only, not queued in the workspace outbox. A cached authorized returning session follows the existing offline lease; a new or incomplete account cannot gain membership offline.

Use the splash, fade/slide, keyboard avoidance, press states, busy indicator and reduced-motion patterns in [motion](../design/motion-and-feedback.md). Keep system keyboard and safe-area behavior native; no fake keyboard or status bar. Standard inline errors and dialogs are inferred from Magnolia. No separate recovery destination is authorized beyond provider-hosted recovery and the existing help/contact surfaces. The Sessions management page is still deferred until its Figma design exists; its backend contracts already exist.

## API mapping

| Page or transition | Operations and timing |
| --- | --- |
| Welcome | `auth.createChallenge`, provider SDK, `auth.registerSession`, `auth.getBootstrap`; all online; no application password endpoint |
| Restore / resume | `auth.getBootstrap`; provider refresh via native adapter, not a new HTTP refresh route |
| Display name | `profile.get`, `profile.update`, then `auth.getBootstrap` |
| Find team | `onboarding.teams.search`; cursor search; latest selection revalidated by mutation |
| Team code | `onboarding.join`, `onboarding.requestCode`, `auth.getBootstrap` |
| Continue without team | `onboarding.skipTeam`, `auth.getBootstrap` |
| Registration/email | `onboarding.claims.create`; if editing contact while pending, cancel/restart after confirmation |
| Verify / continue later | `onboarding.claims.get`, `onboarding.claims.resend`, `onboarding.claims.verify` (verification landing), `onboarding.claims.cancel`; bootstrap after approval |
| Source intro | `preferences.get`, `preferences.options`, `preferences.update` if customized, `onboarding.complete`, `auth.getBootstrap` |
| Logout / own account | `auth.logout`, `profile.delete`, existing own-session operations |

Canonical definitions: [onboarding](../api/onboarding.md), [auth](../api/auth.md), [preferences/profile](../api/settings-and-administration.md).

## Acceptance and analytics

| ID | Acceptance and required checks |
| --- | --- |
| AUTH-001 | Cold/warm startup, restored session and expired/revoked credential route correctly; no artificial splash or duplicate auth prompt. |
| AUTH-002 | Google/Apple/email sign-in and signup, provider cancellation, callback mismatch, fresh proof/PKCE and token-storage failure tested on iOS/Android; password recovery stays provider-hosted. |
| AUTH-003 | Existing identity maps to same user/membership; no email-only merge, no provider overwrite of confirmed name, explicit linking proof required. |
| AUTH-004 | New account confirms name once; restart on another device resumes server-confirmed step; name validation and revision conflicts preserve input. |
| AUTH-005 | Team search and selected status handle stale, unknown, pending-other, registered, and unregistered teams without exposing private details. |
| AUTH-006 | Join valid code as Member; wrong/expired code, throttling, concurrent retry, already-member role preservation and forbidden role input tested. |
| AUTH-007 | Team claim verification and approval enforce unique workspace, verified inbox plus trusted claim, no preapproval admin, pending/expired/rejected states, resend/cancel races, old-client registration races. |
| AUTH-008 | Verify link is single-use, non-GET mutation, address-bound and expiring; separate device and deep-link replay tested, secrets absent from logs/history. |
| AUTH-009 | Skip/resume persists; no-team role null and workspace routes/cache denied. Joining later does not create a new identity; no private workspace data leaks. |
| AUTH-010 | Source intro respects existing preferences, both EXCLUDE-empty defaults only for genuine new settings, INCLUDE-empty remains empty; no-event Home is reachable. |
| AUTH-011 | Interrupted request, app kill, lost success response, duplicate submit, offline first launch and later membership/claim changes never result in false success or stale authority. |
| AUTH-012 | Accessibility, keyboard, safe areas, branded provider buttons, reduced motion and focused error handling on reference phones; PostHog redaction and exactly-once server outcomes verified. |

Use `auth_started`, `auth_finished`, `onboarding_step_viewed`, `onboarding_team_skipped`, `onboarding_team_joined`, `onboarding_claim_started`, `onboarding_claim_approved` and `onboarding_completed` as defined in [analytics](../quality/analytics.md). Provider, step, coarse outcome and duration bucket only; never email, display name, search query, team code, raw token, callback URL, claim ID or team-contact details.
