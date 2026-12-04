# Requirements and release scope

## Product outcome

A member can open the mobile Dashboard at an event, find a team or match, understand the provenance and completeness of its data, and read authorized custom forms, picklists and match plans. An admin has full access to designed resources owned by their workspace, including creating and editing forms, picklists and strategy, and managing team settings. Members have read access or no access to shared features, with only the explicitly documented personal self-service exceptions. Reading cached data and editing an allowed admin draft must remain useful when connectivity drops. The interface must make the difference between local persistence and server acknowledgement clear.

The API is an application backend, not a mirror of database tables. Small page-oriented read models can aggregate several resources, while writes remain owned by resource modules. All operations in this phase use `/v2/app`; the public developer API remains a separate contract. Performance is measured on complete representative operations including authentication, authorization, validation and serialization.

## Scope rules

| ID | Requirement | Verification |
| --- | --- | --- |
| SCOPE-001 | Implement only the current frame families in the design index. Legacy frames and visible links to undesigned destinations do not authorize new pages. | Route inventory mapped to frame groups |
| SCOPE-002 | Deliver mobile first on iOS and Android with one shared Svelte application. Keep web and desktop adapters feasible without designing their layouts in this phase. | Real device journeys plus responsive smoke checks |
| SCOPE-003 | Do not change Collection or implement report collection, `.lovat` import, QR capture, Bluetooth/database exchange, MDEF or Analysis Studio. Preserve integration seams and existing compatibility. | Diff boundaries and migration review |
| SCOPE-004 | Use `https://api.lovat.app/v2/app` for all new app operations, resource-grouped paths and centrally generated contracts. | OpenAPI and route tests |
| SCOPE-005 | Keep existing Flutter and existing server clients usable until explicit cutover. | Compatibility suite and staged rollout |

## Shared functional requirements

| ID | Requirement |
| --- | --- |
| CORE-001 | Typed routes, resource IDs and scoped query keys must preserve selected team, event, season, source scope and return location. |
| CORE-002 | Null, zero, missing, stale, excluded and inaccessible data must remain distinct from storage through display. |
| CORE-003 | Workspace ownership, source visibility and competition team identity must be separate concepts. No client-supplied filter grants access. |
| CORE-004 | Every page specifies loading, ready, empty, partial, error, denied and offline behavior where applicable. Keep usable stale content during revalidation. |
| CORE-005 | Every retriable write has stable operation identity; every concurrent resource edit has a server-enforced base revision. |
| CORE-006 | Sensitive writes, destructive operations and permission changes require current online authorization and are never silently replayed from an old offline queue. |
| CORE-007 | Form definitions and responses preserve their original versions. Report corrections retain provenance. Derived views invalidate when eligible inputs change. |
| CORE-008 | App and server share framework-independent contracts and deterministic domain functions. Database clients and server secrets never enter the client bundle. |
| CORE-009 | PostHog records intentional actions and outcomes using stable user identity with a strict payload allowlist. Private report text, notes, keys, drawings and contact content are excluded. |
| CORE-010 | Every specified behavior maps to meaningful automated or manual verification; coverage percentages alone are insufficient. |
| CORE-011 | Roles are `admin` (formerly Scouting Lead) and `member` (formerly Analyst). Admins manage all designed workspace-owned resources; members never mutate shared data. Forms/Picklists/Match Strategy expose authorized reader states to members. Enforce the same matrix in the API, UI, caches and offline replay. |
| CORE-012 | Preserve legacy `teamSourceRule` and `tournamentSourceRule` mode/items semantics: EXCLUDE-empty selects all authorized eligible sources; INCLUDE-empty selects none. Keep numeric team numbers/tournament keys separate from resolved workspace/event IDs, and never infer authorization from a selector. |
| CORE-013 | Reference the existing repository before replacing a behavior or data shape. Record preserved behavior, explicit policy changes and migration/compatibility tests in the legacy compatibility guide; do not copy incidental legacy security or concurrency defects. |
| CORE-014 | Unified Auth0 sign-in/signup entry and resumable server-derived onboarding; team-code joins create Member; first Admin only after verified/approved registration. A no-team choice never grants workspace access. See AUTH-001–012. |
| CORE-015 | Standard scouting Schedule/Scouters/Responses are own-workspace operational reads with admin-only shift management; preserve legacy schedule compatibility and never conflate analytical source selection with assignment coverage. Both roles may use designed hypothetical Strategy read tools without shared writes. See SCOUT-001–012 and STR-015–022. |

## Performance, resilience and size

These are **acceptance targets**, not measured properties of the present application. The benchmark document fixes the device, build, data set and workload before results are compared.

| ID | Target and boundary |
| --- | --- |
| PERF-001 | Warm common API read operations: p90 under 50 ms from application ingress through response serialization, with authentication and scope checks included. Report p95/p99, cache hit/miss and response sizes separately. Network round trip is a separate client measure. |
| PERF-002 | Cached local page content should paint within 100 ms of a settled navigation on the agreed reference mobile devices. Warm page interaction feedback should begin within one frame; measure jank rather than relying on animation duration. |
| PERF-003 | Initial usable shell target: p90 under 1.5 s for a cold installed-app start on the reference device. A cold server, database wake and first login are separately measured cohorts. No forced minimum splash duration. |
| PERF-004 | Initial web JavaScript budget: proposed 250 KiB gzip for shell and first-screen code, excluding fonts/media. Other features load on demand. Record actual native download/install sizes by architecture; establish a measured release baseline and investigate regressions above 10%. No unsupported universal Tauri size promise. |
| PERF-005 | Never wait synchronously for upstream sports APIs, AI text generation, large exports or analytics delivery on a routine read path. |
| REL-001 | A locally acknowledged draft survives process termination. A server-acknowledged write survives worker restart and safe retry. |
| REL-002 | Offline state cannot be inferred solely from Wi-Fi or browser connectivity flags. An HTTP failure does not erase data or drafts. |
| REL-003 | The server may reject a queued write after revocation or another editor's change. Show the unresolved local draft; never report it as synced. |
| REL-004 | Reauthentication, logout and account switches isolate local databases, caches, queued mutations and analytics identities. |

## Design quality

- Mobile layouts follow current Magnolia frames, use semantic tokens, respect safe areas and the on-screen keyboard, and keep primary actions reachable without covering the last row.
- Touch targets use a 48 CSS-pixel minimum application target where possible, including small icons inside larger hit areas. Dense visuals must not create dense inaccessible hit regions.
- WCAG 2.2 AA is the web accessibility target; native VoiceOver/TalkBack, larger text and gesture alternatives are separate required checks. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- Motion communicates hierarchy, selection or progress. Every decorative effect has a reduced-motion equivalent and may be disabled without losing information.
- Data comparisons include units, aggregation, source, sample size and time/event scope. Rankings and predictions are never presented as official results unless they are official results.

## Definition of complete

A feature is complete when its designed states work with the real resource contract, its draft/error/offline behavior is verified, its accessibility and analytics checks pass, its fixtures are deterministic, and its endpoint is represented in OpenAPI and the page/API traceability index. A screenshot, mock-only interaction, compile pass, or untested endpoint does not alone satisfy this definition.

Release gates are in [testing](quality/testing.md) and [rollout](delivery/implementation-and-rollout.md). Missing visual design is a scope gate, not permission to improvise an entire destination.
