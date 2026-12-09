# Implementation sequence, migration and rollout

This is a delivery plan for the specification, not a record of completed implementation. Preserve the existing Flutter Dashboard, server routes and Collection behavior until an explicit migration milestone authorizes changing them. The current [Dashboard mock PR](https://github.com/HighlanderRobotics/lovat/pull/163) and [LVT-398](https://linear.app/highlander-robotics/issue/LVT-398) remain their own frontend milestone; API integration work should be tracked separately and linked to [LVT-243](https://linear.app/highlander-robotics/issue/LVT-243).

## Ordered delivery slices

| Stage | Deliverable | Exit evidence |
| --- | --- | --- |
| 0. Reconcile baseline | Merge/rebase approved Dashboard foundations, confirm frame allowlist, pin Magnolia and package toolchains, establish fixture/reference devices | Clean independently buildable apps; no root workspace or duplicate renderer scaffold |
| 1. Prove runtime/auth/storage | Bun/Elysia representative slice versus Bun/Hono and Node/Fastify; Auth0 native challenge/session adapter and email/provider recovery proof; SQLite transaction/migration and browser adapter | Correct auth/refresh/revocation/device recovery; benchmark distributions; durable crash-recovered draft |
| 2. Shared contracts and shell | Contracts/client generation, typed routes, bootstrap/preferences, local cache/outbox, Magnolia patterns, telemetry wrapper and splash; current Welcome and onboarding team-claim/join flow | One real end-to-end scoped page, returning/new/skip/join/register journeys, trusted approval and legacy coexistence gate, response validation, no secret/content capture, device startup measurements |
| 3. Home and read analysis | Event roster/schedule/rankings/alliances, Team Lookup, Match/report detail and reused form response views | Source/season/build invariants, official/predicted separation, cache/revalidation and complete drilldown journeys |
| 4. Forms management | Definitions/templates, coverage, assignments/shifts, response review and designed settings | Immutable versions, deterministic assignment, concurrent/offline saves, original-response preservation |
| 5. Settings and administration | Sources, profile/member management, verified email, key lifecycle, export and contact | Authorization fences, last-admin protection, one-time credentials, background export/delivery correctness |
| 6. Picklists | Catalog, scoring, explanation, manual order, sharing/duplicate/export | Reviewed algorithm fixtures, incomplete-data handling, same client/server outputs and conflict recovery |
| 7. Scouting | Schedule/roster/responses, shared coverage and shift editor, standard scouting adapter | Own-workspace source isolation, missed/late counts, current admin save, legacy schedule reader and concurrent-writer parity before enabling writes |
| 8. Strategy | Home, saved plans, shared prediction projection, phase boards/partner notes, Match Predictor, Alliance Viewer, Predicted Rankings | Field/device tests, no lost changes, partial selection/stale response handling, reviewed season/model/RP assumptions, member read tools |
| 9. Release candidate | All in-scope mobile journeys, migration rehearsal, size/performance/accessibility gates and staged deployment | Complete traceability evidence and reversible cutover decision |

Stages may overlap after their contracts are stable. Do not have several agents independently invent the same shared component, endpoint schema or local transaction adapter. Every slice includes its real API, UI states, tests and observability before it is called integrated. Every shared feature must demonstrate an admin editing journey and a member read-only journey, plus API mutation denial, before rollout. No flag may grant shared-write capability to members.

## Database and API migration

Use expand/migrate/contract sequencing. First add backward-compatible structures and indexes, then backfill with resumable checkpoints and compare invariants, then enable new readers/writers by controlled cohorts. Remove old fields/routes only after old-client compatibility windows and observed usage justify it. Schema migrations run as release work, not each API process boot.

Use the [legacy compatibility evidence matrix](../architecture/legacy-compatibility.md) before replacing a resource path. Map `SCOUTING_LEAD → admin` and `ANALYST → member` at the v2 boundary while legacy callers retain their original enum format. Treat the member write restriction as an explicit policy change: test old resources and creator identities without preserving legacy editing privileges. Preserve valid stored `teamSourceRule`/`tournamentSourceRule` mode/items objects, including empty INCLUDE, instead of round-tripping through expanded legacy API arrays. Map numeric source-team selectors and string tournament keys separately from opaque workspace/event IDs. Map other legacy IDs explicitly and retain original report/form versions. Compare representative output semantics: match counts, duplicate reconciliation, null handling, source restrictions, question versions and derived scores. Do not assume matching row counts prove a migration is correct. Never bulk-delete or rewrite existing Collection records to simplify the Dashboard schema.

Prefer one authoritative writer for a resource during each migration phase. If dual writes are unavoidable, specify outbox-backed replication, conflict ownership, reconciliation and failure visibility; do not perform two unrelated writes and call them atomic. Read shadowing may compare old/new outputs with scrubbed logs while serving only one user response.

`/v2/app` is a new application boundary. Existing public/legacy consumers continue using their existing paths. API keys for the public API do not become app-session credentials. A gateway routes only the new prefix to the new service, enabling a bounded rollback without redirecting all traffic blindly.

## Feature flags and rollout

Flags are server-authorized capability gates with stable client defaults. They cannot grant a permission the server denies. Separate native auth, data reads, writes, picklists, strategy boards and optional predictions so a faulty derived feature can be disabled without losing core event lookup. A cached flag may hide a feature offline, but it cannot authorize sensitive writes.

Roll out to internal test accounts, then a small consenting team cohort, then a controlled event cohort, then broader mobile users. Observe error rates, tail latency, pending-write age, conflicts, database pool pressure, source freshness, crash rate and missing-data patterns. Compare against the fixed release baseline. Product engagement is useful but cannot replace correctness and operational telemetry.

No rollout step here authorizes a production deploy from this documentation branch. Deployment and merge remain separate actions.

## Rollback and recovery

Keep previous signed native releases and compatible web/API artifacts available. A server rollback must understand data written by the new client during the coexistence window. Keep additive schema changes until rollback is no longer required. Do not promise recovery by downgrading a database schema that discards new form versions or queued edits.

If a write feature is disabled, preserve local drafts and show the specific pending state; do not purge the queue. If authorization is unavailable, fail closed for private online reads/writes while following the explicitly bounded offline-cache policy. Rehearse database backup restore, outbox replay, Redis rebuild and interrupted migration in a nonproduction environment.

## Review packet per implementation PR

Each PR links requirement IDs, frame groups, API operation IDs and relevant existing-code evidence; explains behavior changes and data consequences; includes exact relevant checks with results and baseline failures; includes mobile screenshots/device evidence for changed UI; and identifies migration/rollback implications. Generated OpenAPI/client/fixtures update together. No prose claim of “full coverage” without the verification manifest and artifacts.

## Specification validation

For this documentation branch, verify local links/anchors, fenced examples, unique method/path and operation IDs, `/v2/app` namespace, frame identities against the source inventory, page/API cross-references and scope boundaries. Run the repository structure checker and whitespace check. Runtime suites, device tests and load tests are future implementation gates and must not be reported as executed by this specification change.

The December 3 current mobile design reconciliation expands this integration spec, not the separately scoped LVT-398 mock milestone. Enable Scouting reads before writes; release v2 shift writes only after a single authoritative schedule writer and legacy Collection/Flutter reader compatibility are proven. Gate forecast outputs independently until validated season/model definitions exist. No new Collection, QR ingestion, MDEF, Analysis Studio, Sessions UI or dedicated tablet/desktop implementation is implied.
