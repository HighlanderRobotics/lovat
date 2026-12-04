# Verification, coverage, and release gates

Status: required evidence for implementing this specification. This document defines tests to build and run; it does **not** claim that the proposed rewrite, benchmarks, or device journeys have already passed. The current repository's baseline failures must remain separately identified. A specification-only change needs document/link/contract consistency review, not claims of runtime verification.

## Trace every behavior to evidence

Maintain a machine-readable verification manifest alongside the implementation. Each record names a requirement ID, page/state and Figma frame, concrete API operation IDs, test IDs, deterministic fixture, test level, owner, and result-artifact location. Use `planned`, `passing`, `failing`, or `blocked`; planned tests do not count as coverage. An operation without a page may exist only as a justified dependency of an allowed flow, such as session registration or export polling.

| Requirement family | Required page/API evidence |
| --- | --- |
| SCOPE-001–005; CORE-001–015 | [Requirements](../requirements.md), design index, route registry, all API contracts; scope, identity, provenance, admin/member access, source-rule compatibility, existing-code evidence, typing and telemetry checks |
| SHELL-001–008 | [App shell](../pages/app-shell.md); auth/bootstrap/preferences; cold start, restoration, account isolation, navigation, splash and lifecycle events |
| AUTH-001–012 | [Login/onboarding](../pages/auth-and-onboarding.md), `auth.*`, `onboarding.*`, self profile/preferences; returning and new users, no-team skip/resume, provider proof, code throttling, claim approval and old-client races |
| HOME, SCHEDULE, RANK, ALLIANCE, EVENT-ACCESS | [Home/events](../pages/home-and-events.md); event projections, cards, filtering, correct unknown/partial states |
| TEAM-01–10 | [Team Lookup](../pages/team-lookup.md); metric/response provenance, denominators, source scope, cached reads and drilldown reuse |
| MATCH-01–05; REPORT-01–05 | [Matches/reports](../pages/matches-and-reports.md); score/RP semantics, predictions, timeline, flags and authorized corrections |
| SCOUT-001–012 | [Scouting](../pages/scouting.md), every `scouting.*`, existing report inspection; operational scope, coverage/denominators, identity, shift validation, old-client compatibility and role matrix |
| FRM-001–018 and T-FRM-* | [Forms](../pages/forms.md), every `forms.*` operation; versions, five question types, assignment/shift atomicity, historical responses and export |
| SET-001–018 | [Settings/administration](../pages/settings-and-administration.md); preferences, membership, verified email, keys, exports, contact and logout |
| PICK-001–014 | [Picklists](../pages/picklists.md) and `picklists.*`; scoring mode, weights, missing inputs, ties, manual order, saved revision and offline drafts |
| STR-001–022 | [Strategy](../pages/strategy.md) and `strategy.*`; selected match/alliance, notes, board objects, revisions, draft persistence, permissions, plan list and three read-only forecast tools |
| PERF-001–005; REL-001–004 | Benchmark artifacts, device traces, failure injection, local database/outbox and compatibility evidence |

The manifest expands each range and operation family into concrete records. CI rejects missing IDs, duplicate operation IDs, broken page/API links, stale generated clients, unapproved routes, and requirements with no meaningful check. One test can prove several requirements; a hundred trivial assertions cannot compensate for an untested permission boundary.

## Coverage thresholds

**Critical handwritten domain, authorization, and synchronization logic must reach 100% branch coverage**, including validation/reconciliation decisions, source filtering, idempotency, revision fences, conflict handling, deletion, and account partitioning. Declare critical files explicitly; new critical code joins that set by default. Require positive and negative policy cases in addition to the counter. For all other new handwritten code, target **at least 90% line and 85% branch coverage**, measured per owning package and changed feature so a well-tested package cannot hide an uncovered one.

Exclude generated clients/types, generated migrations, third-party libraries, declaration-only files, build output and fixtures from these counters. Exclusions are explicit paths with a rationale; handwritten adapters, exception paths and inconvenient branches are not automatically excluded. Native code needs a demonstrated coverage toolchain or an explicitly recorded release-gate exception with equivalent behavioral evidence; do not relabel unmeasured native branches as covered. Narrow unreachable-code exclusions require review and explanation. Keep fixture and test helpers outside the production denominator.

Coverage is a floor, not the correctness claim. Tests assert visible outcomes, persisted invariants and authorization decisions. Do not write a second copy of a sorting/calculation implementation and compare the two. Use small independently calculated examples, boundary tables, property tests, and mutation testing targeted at critical decisions; a deliberately inverted permission or missing revision check must fail a relevant test.

## Test layers and ownership

| Layer | What it must establish |
| --- | --- |
| Domain unit/property | Pure calculations, type unions, ranges, canonicalization, sorting/ties, denominator rules, missing values, version compatibility, deterministic assignment preview and local state transitions |
| Contract | One schema source produces OpenAPI/client types; valid/invalid requests, required/unknown fields, limits, problem codes, headers, response redaction, complete union handling and backward-compatible serialization |
| API integration | Real PostgreSQL and Redis, actual middleware and transactions; ownership/source grants, conditional requests, receipts, outbox, jobs, atomic batch failure, row locking and cache invalidation |
| Repository/local database | Real local storage adapter/migrations, transactions, partitioned query keys, stale response guards, draft durability, storage limits and outbox dependencies |
| Component/visual | Magnolia variants, content hierarchy, all designed states, long/empty content, keyboard/focus, safe areas, typography, reduced motion and deterministic screenshots |
| Browser/device journey | Actual app navigation and native boundaries, real HTTP contracts, deep links, share/download, secure storage, app termination/resume, network loss and assistive technology |
| Load/security/migration | Tail latency, saturation/failure behavior, confidentiality, compatibility, data transformation and reversible rollout evidence |

Unit suites may use fakes at explicit boundaries. Integration suites must not substitute an in-memory map for PostgreSQL transactions or Redis revision/fence behavior. Provision isolated test databases/namespaces; seed synthetic data, pin clocks/randomness where appropriate, and clean up safely. Never point destructive fixtures at an unverified database URL. Provider/Auth0 boundaries use deterministic local responses for most tests and a small dedicated integration environment for real callback/refresh behavior.

## Data properties and representative cohorts

Fixtures include at least two workspaces, both roles (`admin` and `member`), a shared source, a revoked source, two robot builds, multiple seasons/events, partial schedules, historical definitions and enough rows to cross cursor boundaries. Cross representative cohorts: admin/member, owned/shared/denied, first/repeat navigation, cached/uncached/offline, small/large datasets and narrow/large-text displays. Cover high-risk combinations explicitly instead of multiplying every case blindly. A person with an active workspace membership may have either role; tests must not confuse the `Member` resource with the read-only `member` role.

Required invariants include:

- Reordering equivalent inputs preserves declared totals and rankings; declared tie-breaking makes output deterministic. Duplicate retry identity cannot increase response count or apply a mutation twice.
- Adding an inaccessible report never changes a caller's counts, charts, search results, media access or ETag. Narrowing a source scope cannot expose additional records.
- Missing values remain missing through storage, computation and display; measured zero remains zero. Single-choice shares use answered observations; multiple-choice shares can sum above 100% under the declared denominator.
- Several reports for one robot-match do not give that match unintended extra weight. Custom-form responses retain their separate submitted identities and explicit version grouping.
- Renaming/removing choices cannot alter historical rendering. Assignment preview preserves protected work, respects capacity, reports leftovers and is deterministic for the same draft/base revision.
- Applying an outbox delivery twice or out of order cannot roll back a revision. Pagination neither duplicates nor skips records within its declared snapshot.

## Role and source-rule contract matrix

The [central permission policy](../architecture/auth-and-permissions.md#roles-and-capability-policy) is normative. Expand it into a data-driven allow/deny matrix covering **every operation**, including safe preview POSTs, export jobs, canonical-resource reads, cache hits and idempotent replays. Run those cases through actual middleware and resource services; hiding a control is not authorization evidence.

| Boundary | Required proof |
| --- | --- |
| Workspace admin | Can use every in-scope workspace feature and manage workspace-owned Forms, Picklists and Match Strategy, including a different creator's resources. Creator-private visibility does not deny a workspace admin. Role never grants another workspace's data, another person's credentials, session secrets or personal account controls. |
| Member reader | Can inspect authorized scouting roster/coverage/responses, custom forms and responses, shared picklists and shared match plans/boards/notes. Navigation, tab changes, board pan/zoom, Back and close cause no shared-resource creation, editor draft, autosave, assignment change or write request. Creator-private resources and administration features are denied where the policy specifies no access. |
| Member mutation denial | All shared create/edit/delete/duplicate/share/publish/reorder/weight/mode/assignment/shift/correction/note/drawing/schedule-acknowledgement operations fail for a member, even with a previously valid URL, captured payload, ETag, forged capability or old admin idempotency key. A readable resource returns the specified capability denial; hidden resources retain the generic not-found response. Database state, revision, outbox and success analytics remain unchanged. |
| Personal self-service | Own profile, preferences, favorites, private report flags, session controls and contact submission follow their explicit contracts for both roles. They cannot edit another person's personal state or promote a role. A private flag cannot change shared report reliability, exclusion status, totals or another person's view; do not delegate this path to the legacy flag-threshold mutation. |
| Read-derived export | Where the resource policy allows it, a member can export only data they can already read. Job creation is a bounded read-derived action, not permission to change a form, ranking or plan; general workspace export remains admin-only. Creation, polling and download recheck the accepted resource scope and current grants. |
| Read-derived Strategy tools | Member/Admin may select hypothetical participants and read scoped forecasts, with no plan/board/resource writes; invalid selections and stale/foreign snapshots denied or unavailable. Internal jobs are bounded and do not create workspace-editable resources. |
| Role change while active | An observed admin-to-member change immediately replaces editor controls with authorized read-only content, blocks in-flight completions from restoring old capabilities, and stops draft replay. Preserve unsent content in an isolated blocked state only while read entitlement remains, without reporting it synced. If the new role loses read access to a private list/quick board, lock and purge its content/draft under the offline policy. Replay after a role change must authorize the current role before returning an old receipt or accepting a queued mutation. |
| Legacy role mapping | `SCOUTING_LEAD` maps to v2 `admin`; `ANALYST` maps to v2 `member`. Legacy consumers keep their existing enum contract during coexistence. Unknown/malformed roles fail closed and client-supplied role labels cannot escalate permission. Bootstrap, member DTOs, query filters, capability derivation and analytics all use the declared mapping. |
| Rule serialization | `teamSourceRule` retains numeric source-team items; `tournamentSourceRule` retains tournament-key strings. Preserve `mode` plus sorted, deduplicated `items`; do not translate saved rules into nullable arrays or silently invert the mode because its complement is shorter. Omitted PATCH fields remain unchanged. |
| Empty and changing universes | `INCLUDE` with `items:[]` resolves to no eligible sources; `EXCLUDE` with `items:[]` resolves to all authorized eligible sources. Both are valid. Newly eligible sources enter an exclusion rule unless excluded; an inclusion rule remains fixed. An empty authorized universe stays empty, never broadens to unrestricted data, and never triggers a fallback to a default team. |
| Authorization before selection | Resolve rules against the authorized source universe and season context. Exclusion is not a grant. Revocation, unknown identifiers, stale selectors, mixed seasons and corrupt stored rules follow the central source contract; corrupt state cannot become all-source access. Saved picklist/export snapshots remain resolved immutable scopes, separate from mutable preference rules. |

Add phone journeys for member inspection of each editable feature, admin creation/editing of the same feature, and downgrade while its editor has an unsent draft. Assert absence of network mutations during member read journeys, not only absence of visible buttons. Check that both API response bodies and `304` revalidation obey the role change, and that cached pages do not restore a prohibited editor after process restart.

## Concurrency, offline, and security failure cases

Exercise crashes before local commit, after local commit, after request transmission, after server commit, and before acknowledgement/outbox publication. The user-visible distinction between local draft and confirmed server save must survive each restart. Kill the app with later unsent edits while an earlier write is in flight; an old acknowledgement cannot clear the newer draft.

Test airplane mode, connected Wi-Fi without usable internet, captive-portal/non-JSON responses, slow/flapping links, timeout, `429`, transient `5xx`, full storage, browser eviction and migrations interrupted mid-transaction. Queue only operations expressly declared queueable. Online-only administration/destruction never replays after reconnect. Expired receipt/authorization leases require the specified review/reauthentication; cached capabilities do not grant fresh permission. Verify seven-day cache boundaries with clock-controlled tests and protect drafts on cache eviction.

API security tests cover token/session substitution, unknown signing keys, nonce replay, revoked binding with a still-valid JWT, last-admin removal, object-ID manipulation, unauthorized source filters/cursors, media/download expiry and native-command permissions. Concurrent removal/account-deletion attempts must not orphan a workspace; a separate count followed by deletion is insufficient. Test permission loss between cache lookup and response release, Redis restart/fence loss, database unavailability, and failed revocation publication. Both a body and `304` must be denied when authorization cannot be established. Secrets must be absent from logs, errors, snapshots, crash attachments, analytics and clipboard operations not explicitly requested.

For concurrency, run two editors against the same resource, duplicate requests with the same key, changed payloads reusing a key, stale ETags, simultaneous key revocation and use, and cache-fill/write races. Check database state and durable outbox, not only HTTP codes. A min-revision read returns sufficiently fresh data or the documented failure, never an older `304`.

## Mobile, accessibility, and visual acceptance

Run the critical journeys on real supported iOS and Android devices; an emulated browser does not prove secure storage, native authentication, system share, back gestures or app lifecycle. Fix reference devices and OS/webview versions before collecting performance evidence. Browser automation covers the shared interface in Chromium and WebKit plus the supported-browser smoke matrix; native release checks remain separate.

Inspect the 393 px reference, a narrower supported phone, larger text, landscape/keyboard constraints and safe areas. At tablet/desktop widths verify a usable bounded composition; do not invent unapproved layouts. Use deterministic screenshots for loading, ready, empty, partial, denied, error, pending and conflict states. Freeze fixture time and animation for snapshots, then separately verify motion and reduced-motion behavior. Review a changed image; never approve baselines automatically to make CI pass.

Automated accessibility checks cover names, roles, contrast and focus errors. Manual VoiceOver/TalkBack journeys verify traversal, route announcements, dialogs, chart alternatives, drag alternatives, status updates and focus restoration. [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/) and the [accessibility specification](../design/accessibility.md) define the target. Keyboard/tap alternatives must complete assignment, picklist and board interactions without precision dragging.

## Performance, migration, and rollout gates

Use the [runtime comparison](../decisions/api-runtime.md) and [performance boundary](../architecture/caching-and-performance.md) as the benchmark protocol. Pin release build, hardware, region, dataset, schema, connection pool, concurrency and read/write/cache mix. Measure warm endpoints individually with authentication and serialization included; report p50/p90/p95/p99, throughput, timeouts, errors and payload sizes. Separate hit, miss, `304`, mutation, cold process and database wake cohorts. Instrument a coherent cache hit to prove **zero SQL**, including hidden last-seen/analytics writes. Do not remove authorization to meet 50 ms.

Device traces establish local paint, initial usable shell, action feedback and frame jank under realistic chart/data loads. Track native install/download sizes and web chunk budgets. Inject Redis loss, pool saturation and delayed workers; degraded operation must remain bounded and correct. PostHog latency samples are not the operational SLO denominator.

Migration tests run on synthetic fixtures and approved scrubbed representative snapshots: row counts alone are insufficient. Compare ownership, source grants, ID mappings, metric outputs, original form/response versions, null semantics and audit provenance. Verify the explicit legacy-role mapping and lossless source-rule migration, including both empty modes, unknown historical identifiers and newly authorized sources. Distinguish retained behavior from the intentional changes recorded in [legacy compatibility](../architecture/legacy-compatibility.md), including member write denial and independent personal flags. Verify old Flutter/server consumers continue working, new and old readers agree within documented tolerances, schema changes support staged deployment, and failed migration preserves recoverable data. Rehearse backup restore and rollback against the tested schema/version boundary; reverting a client must not require destructive data conversion.

PR gates run formatting/types, relevant unit/contract/integration checks and changed-page visual/accessibility tests. Release candidates add complete critical phone journeys, performance/security/migration gates and staged cohort monitoring. Record exact commands, commit/build, environment, pass/fail counts, remaining baseline failures and artifact links. Quarantined/flaky critical tests do not count as passing. Stop optional expansion once the concrete gate is resolved; retain regressions for demonstrated risks. Roll out only when traceability, correctness, privacy and rollback evidence are complete.

### Registration and authentication integration gate

Use deterministic provider and mailbox fixtures, then real non-production Auth0 tenant/device tests. Inject lost responses, duplicate join requests, link scanners, stale/replayed verification, claim expiry/review rejection, arbitrary contact email, dual v1/v2 registration attempts and simultaneous approval/cancel. Verify no admin/workspace access before trusted approval, no source widening on legacy migration, no secrets in logs/telemetry/URLs, and cross-device resumption without replaying a completed mutation. Confirm policy publication before a newly joined session receives private reads. Test a no-team session directly calling every workspace route; it must fail closed.

### Latest Strategy and Scouting integration gates

Create deterministic fixtures for exact six-slot/three-slot hypothetical compositions, duplicate and missing participants, unsupported/partial seasons, true zero versus missing, tie probability, completed official results plus remaining qualifications, RP/tiebreaker and forecast expectations, cancellation and out-of-order responses. Verify full-cohort ranking before pagination, equal model/input/source parity across scheduled and hypothetical computations, bounded worker builds, source revocation before result delivery, no member plan writes and no cross-composition cache reuse.

For Scouting, fixture legacy source-team/tournament/shift UUIDs, actual ordinal and team1–team6 station mapping, distinct scouter IDs unrelated to dashboard users, archived history, multiple scouts per slot, duplicate reports and transport retries, unknown/canceled/final/grace/late matches, old schedule reader compatibility, protected assignment edges, concurrent v1/v2 writes and revoked admin receipt retries. Compare legacy consumer outputs before enabling v2 shift save; if not equivalent, disable writes. Assert personal INCLUDE-empty and EXCLUDE-empty rules do not alter own operational counts, do not grant access to another team, and remain unchanged. Verify offline draft does not become an outbox save. Tests and device runs are planned acceptance, not executed by documentation review.
