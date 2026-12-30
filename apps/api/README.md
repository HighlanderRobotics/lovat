# Replacement Lovat API

Ground-up implementation for [LVT-243](https://linear.app/highlander-robotics/issue/LVT-243). This application does not import or delegate to legacy handlers. Existing production deployment still uses `apps/server`; changing the traffic target is a separate release action.

## Structure

- `app.ts` registers Elysia routes and `runtime.ts` serves them with Bun. `http/` owns endpoint declarations, payload limits and authorization policies.
- `services/` owns accounts, API keys, Collection, reports, schedules, onboarding, training, analysis, predictions, events, exports and Slack. The composition root lists each module and records route ownership.
- `services/analysis/` uses public service interfaces. Matches delegates scouting observations to Reports, while Tournaments gets team names from Teams in one batch. Reports owns the legacy 2026 adapter selection and versioned report reads. `repository.ts` composes these interfaces for the API.
- `@lovat/games` owns season constants. `@lovat/analysis` owns metrics, facts, aggregation and prediction. `metrics/` exposes 2026 compatibility adapters.
- `domain/` owns report validation/persistence, grading and transactional effect creation.
- `identity.ts`, `state.ts`, `signatures.ts` and `sockets.ts` provide identity, Redis, signed callbacks and training transport.
- `@lovat/api` owns reusable report, Collection lifecycle, training, metric and error schemas. Its optional legacy export supplies the extracted OpenAPI definitions; its effects export defines the worker protocol.

All 137 inventoried HTTP routes have registered replacement handlers, plus v3 analysis/metadata and the training WebSocket transport. Registration coverage is checked automatically. It does not establish complete behavioral parity: see [qualification evidence](../../docs/server-rewrite-qualification.md).

## App API v2

The same Bun listener can serve the Elysia app API under `/v2/app`. The [operation inventory](../../docs/rewrite/implementation-status.json) tracks implemented routes against the 129-operation mobile specification. The current slice covers challenge and session lifecycle, saved source preferences and options, profile get/update, onboarding search, skip, join and source-introduction completion, event Home, match schedules, rosters, standings and alliance selections, team favorites, workspace and member management reads, member renaming, team-code requests, and support request intake.

Apply the additive App API migrations before setting `LOVAT_V2_ENABLED=1`. Configure the Auth0 public client allowlist, versioned session-binding HMAC keys, and a separate revision HMAC key. The v2 API uses the same configured issuer and audience as the existing API. Its Redis connection must support `INFO server` and `CONFIG GET maxmemory-policy`, with `noeviction` protecting session state and fences. Rotate binding keys by retaining the previous versions until affected sessions expire or are revoked.

Official standings come from the worker's stored event ranking snapshot. The API computes average-score and record rankings from stored qualification results, excludes surrogate appearances, and leaves unresolved results unranked. All modes preserve their own pagination revision.

Report notes and personal flags recheck current source grants, and corrections preserve captured note text in their history. The timeline uses capture sequence for new submissions. Older reports use the retained capture when available, or stable event-time ordering with partial timing status. For legacy reports without a recorded submission time, the original note timestamp uses the capture start time.

Scouting coverage uses only the current workspace's accepted competition reports. The shift editor saves into Collection's existing schedule, preserving started and completed assignments. Coverage uses the ten-minute final-result grace rule when an authoritative finalization timestamp exists. The route inventory check compares the registered v2 contracts with the implementation inventory. Pass `--require-v2-complete` to fail the check while any specified operation is pending.

The support endpoint requires a server-set `LOVAT_V2_CONTACT_RECIPIENT`. Contact messages and team-code guidance use the existing delivery outbox. Enable email effects on the continuous worker with its approved `RESEND_KEY` and `EMAIL_FROM`. The worker drops expired team-code requests and rechecks the original verified team contact before delivery. Staging currently has email effects disabled and does not have a support recipient configured.

Warm authenticated preference and profile reads return `X-Lovat-Cache: hit` after Redis validates the current identity, preference revision and session fences. The integration suite exercises these reads with Prisma configured to reject queries. Report timelines cache their bounded materialized projection in Redis after checking the current source grant and reading the captured inputs from PostgreSQL. A cache miss or unusable entry falls back to the authoritative projection, and a changed capture makes the previous entry unreachable. Timeline cache hits still check PostgreSQL and do not expose the authorization-cache header. The current Dashboard build still uses the compatibility API and keeps its existing session behavior.

## Local setup

Use Bun 1.4.4 for this app and Node 22.20.0 for shared package tooling. Run `npm ci && npm run build` in `packages/db` with a verified database URL, then `bun install --frozen-lockfile && bun run build` here. The install script installs/builds the API and games packages using their own npm lockfiles. Bun path links ensure that rebuilding a game cannot leave copied code stale. Copy `.env.example` to a private `.env`, verify the database URL, and apply reviewed migrations through the release/database owner. The API never runs migrations or provider imports during startup or requests.

Start with `bun run start` (Bun loads the private local environment). Readiness probes PostgreSQL and Redis; liveness remains available while draining. Configure the worker with `API_EFFECTS_ENABLED=true`, matching Redis URL/prefix, and the relevant delivery credentials when testing the replacement. The existing Server does not enable this flag automatically.

Auth0 JWT signatures use cached JWKS. Existing users require one authoritative local identity read; only a new subject fetches its initial profile. API keys are hashed and checked against current ownership on every request, so revocation takes effect immediately. Collection uses a team code and scout identity independently of Auth0. Training browser/attempt tokens are stored as hashes. v1 signed-in analysts retain analysis access without team membership; v3 requires a verified team.

Slack callbacks verify the raw request HMAC. OAuth states are random, expire after ten minutes and are consumed atomically. Configure the exact allowed browser origins for HTTP and training sockets. Native clients may omit Origin.

## Resource and latency controls

The API admits four HTTP requests and uses a four-connection PostgreSQL pool with an eight-second statement timeout. Expensive analyses share one work slot and at most four queued calculations, with a five-second queue wait. The executable uses Bun `--smol` mode for slower heap growth and more frequent garbage collection.

Analysis reads at most 5,000 reports and 100,000 events, with at most 10,000 events per report. Legacy events are hydrated in batches of at most 1,000 reports / 20,000 events. Short repeatable-read snapshots recheck source visibility before payload reads, then release the SQL connection before calculating metrics. Generic JSON reports use 512 KiB payload batches (up to 2 MiB for an individual stored report) and a 16 MiB dataset preflight. Detailed exports also check the combined note/description size before loading text, with a 4 MiB limit. Oversized requests return 413 rather than silently averaging a truncated dataset. Analysis bodies are limited to 64 KiB; report/lifecycle/legacy bodies to 1 MiB. Catalog requests are paginated, with a maximum page of 500.

The API and Worker share the database helper that commits a report revision and its outbox record in the data transaction. The Worker publishes monotonic revisions and delivers durable email/Slack effects with retries. Training submissions create neither competition revisions nor robot warnings.

`@lovat/api/scopedCache` provides atomic Redis revision validation, bounded and coalesced fills, writer fencing, and reconciliation. Writers establish a fence under the same PostgreSQL advisory locks used by reconciliation. A fill can publish only while every dependency matches its snapshot. Recovery creates a new snapshot identity even when a rolled-back write leaves the durable revision unchanged.

The analysis service can use batched Redis entries keyed by one team, one metric, effective source rules, request filters and the transitive formula version. It reads the same revision keys the Worker publishes, and checks the Redis epoch and revision vector atomically before reading or publishing. A changed revision or unavailable cache falls back to the database. The local benchmark uses synthetic revision keys to exercise this path. Set `LOVAT_METRIC_CACHE=1` after deploying the metric-writer revision migrations to serve live cached computations. Every hit checks a batch of committed PostgreSQL revisions after reading Redis. This covers the delay between a legacy write committing and Worker publication. The hit path still queries PostgreSQL. A missing Redis revision is eligible only when the corresponding committed revision is zero. Staging emits aggregate hit, miss, and stored-entry counts without request inputs.

The strict zero-SQL analysis mode still requires every production writer and authorization path to participate in the pre-commit Redis fencing protocol. The live cache uses the durable PostgreSQL revision guard until that protocol is qualified.

Identity and public recovery/Collection rate limits use atomic Redis budgets and fail closed if controls are unavailable. Public limits currently use the socket peer address; a reverse proxy must be considered during deployment qualification.

## Adding a metric or feature

Define a metric with `defineMetric` or `defineDerivedMetric`:

1. Declare its stable ID, aliases, season, formula version, unit, precision and required facts.
2. Supply its Zod output schema, including structured output when needed.
3. Calculate a pure per-report state.
4. Reduce report states into a match value.
5. Define how match and tournament values combine.

Register it in the season registry and add representative fixtures. The registry publishes output JSON Schema, resolves dependencies once, detects cycles and exposes the metric through the generic endpoint. The loader fetches events only when required, and shared facts avoid scanning the same timeline for each metric.

For a new API feature, put reusable request/response definitions in `packages/api`, add its owning service module, register its authorization policy in the composition root, and add behavior coverage. Do not import another application's source.

## Annual game updates

See [game-module development](../../packages/analysis/README.md). The v3 game catalog, report envelope, analysis and prediction endpoints select a game contract. New payloads use versioned JSON storage. Legacy uploads reject non-2026 seasons with a client-update error. Clients and 2026-specific training/schedule adapters still need deliberate annual updates.

## Metric semantics

All 22 numeric metrics and nine categorical breakdowns are implemented for 2026. Reports contribute equally within a match; matches contribute equally within a tournament. Rates pool quantities and valid durations before dividing. Later tournaments receive 80% weight at each recency step, ordered by date and key. Missing values stay distinct from measured zero. Points apply the accuracy scale once and keep climb bonuses separate.

Autonomous ends at 23 elapsed seconds. Successful climb timing uses time remaining. Multi-select categories describe prevalence and can sum above one. Internal calculations retain precision; v3 rounds at the response boundary. These consistent formulas resolve legacy endpoint disagreements, so v1 analysis/CSV differences must be reviewed before switching existing clients.

`POST /v3/analysis` accepts optional `sources.teamNumbers`, `sources.tournamentKeys`, `matchKeys`, and `reliability`. Use `matchKeys` for specific robot-match slots and `reliability` to narrow observations to verified or unverified competition reports. Predictions accept the same optional source-team and tournament selectors for their historical inputs. Source selections intersect saved authorization. An omitted selector preserves the existing scope, an empty array selects no observations, and neither endpoint includes training, practice or flagged reports.

The v1 categories, breakdowns, metric detail, and scouting notes accept an optional `tournamentKey` to narrow the existing source selection. Metric detail applies it to chart points, autonomous paths, and the comparison population.

## Verification

Run:

```sh
bun run test
bun run lint
bun run format:check
bun run inventory:check
```

For disposable loopback services named `lovat_test`:

```sh
LOVAT_DB_TEST=1 LOVAT_REDIS_TEST=1 DATABASE_URL=postgresql://lovat_test:lovat_test@127.0.0.1:5432/lovat_test REDIS_URL=redis://127.0.0.1:6379 bun run test:integration
```

The database suite exercises native HTTP, lifecycle retries, tenant denial, analysis, exports, API keys, signed verification, joining, training and authenticated WebSockets. Redis tests cover atomic budgets, one-time OAuth state, cache expiry, racing fills, stale writer ownership, rollback reconciliation, and missing revision metadata. CI provisions disposable PostgreSQL and Redis.

`bun run inventory` records each legacy route's replacement module and policy. Its coverage field explicitly describes registration only. `bun run benchmark` measures the pure engine. `tools/benchmark-http.mjs` measures local HTTP, PostgreSQL and Redis with synthetic identity; use the same disposable-service guard above. Neither benchmark establishes production latency or an old/new comparison.

Build the image from the repository root with `docker build -f apps/api/Dockerfile .`. External-provider staging, consumer compatibility, soak tests, rollback rehearsal and traffic cutover remain release gates.

## Local rollout qualification

Build the legacy Server with its Node 22.20.0 toolchain, then run `bun run test:rollout` here with the disposable-service flags above. Node 22.20.0 must be on PATH (or set LOVAT_NODE_EXECUTABLE). The test runs both real server compositions over loopback HTTP, checks report/key/tenant compatibility, stops the replacement gracefully and verifies the legacy server can continue without a schema rollback. Helpers use a clean scratch directory and explicit synthetic configuration; external HTTP is blocked.

The API workflow also builds the pruned production image, starts it under a 512 MiB / one-CPU container limit, checks readiness/catalog/authentication and verifies clean shutdown. This is local/CI qualification; live Auth0, Slack, email and production traffic changes are separately deferred.

The HTTP benchmark now measures a separate server process. BENCHMARK_MATCHES controls unique team/match groups; BENCHMARK_SOAK_SECONDS adds cold/warm soak and liveness checks. Fixture setup and the HTTP client are excluded from server RSS/CPU. See the qualification document for exact workloads and observed limits.

## Dashboard compatibility resources

The dashboard integration branch adds `/v1/manager/workspace/{forms|templates|strategies}` (paginated GET), with GET/PUT/DELETE on `/{id}`. These endpoints persist the existing Svelte Dashboard models; they are **not** the proposed `/v2/app` resource contracts. Reads derive the workspace from the current verified membership. Shared writes require the current Scouting Lead/Admin role; private boards require their owner. Unknown fields, invalid question/board shapes and payloads over 512 KiB are rejected.

Conditional writes use `If-Match: "revision"` (`"new"` for a new document) and a UUID `Idempotency-Key`. A PostgreSQL transaction serializes team writes and commits the new document, immutable snapshot and retry receipt together. Stale edits return 412; key reuse with different content returns 409. Existing form targets and response answers/captured questions remain immutable. Read-only clients do not receive private boards. Each list page holds at most 20 documents. These snapshots are an additive staging persistence bridge; dedicated version/response resources, media authorization, retention and the complete v2 surface remain separate release work.

Additional compatibility routes support team-scoped member rename/removal (including last-Admin protection and key revocation), exact INCLUDE/EXCLUDE preference rules, atomic event shift replacement using the preceding schedule hash, and source-scoped team/match CSV export. Existing legacy clients keep their old paths; the Flutter Dashboard has not adopted these additions.

### Repeatable staging examples

After applying reviewed migrations and building the API/database packages, run:

```sh
python3 apps/api/tools/seed-staging.py --bun /path/to/bun-1.4.4
```

The launcher verifies the linked Lovat project, resolves only the staging environment, compares its public database endpoint against production, and keeps credentials out of output/files. It reuses the worker's validated TBA importers for the 2026 catalog and `2026casnf` roster/matches, then adds deterministic, clearly labeled examples for team 8033. Existing records are not overwritten. `--only catalog` or `--only dashboard` restricts the run. No notification effects are created. Never run these tools as startup hooks.

Verification includes `test/dashboard.integration.mjs` against a disposable loopback `lovat_test` database, in addition to the standard API suite. This staging work does not establish production release qualification or completion of the proposed 129-operation v2 specification.

### Production scouting data in staging

`python3 apps/api/tools/copy-production-reports.py --bun /path/to/bun-1.4.4` copies only non-training reports sourced by team 8033 at `2026casnf`. Add `--dry-run` for a read-only preflight. The launcher verifies the Lovat project and distinct database endpoints; the production connection enforces `default_transaction_read_only=on`, and every production transaction also declares READ ONLY.

The copy preserves report/event IDs and reliability, retains source-team ownership, verifies the event slots and rejects ownership collisions. Existing staging records are skipped. It copies only the required scouters and reports/events; accounts, credentials, membership, training sessions and notifications are excluded. The earlier deterministic example reports are retained as training fixtures so they do not affect real analysis. Analysis revisions are refreshed for affected teams. Output contains aggregate counts; report contents and database URLs are never written to files or logs. This is an append-only staging seed, not an ongoing production mirror.

Add `--shifts` to the same launcher to replace only team 8033’s staging `2026casnf` shift plan with production’s exact ranges and six-station assignments. This mode preserves production IDs, copies only the required scouters, checks ownership collisions, locks the staging team and verifies the copied plan against a normalized source hash. `--shifts --dry-run` reads both environments without writing. Repeating the copy restores that scoped staging plan; it does not touch other events or teams.

### Overview statistics and stored autonomous results

`GET /v1/analysis/overview/team/:team?tournamentKey=2026casnf` returns raw and accuracy-adjusted scouting scores, public TBA OPR, public Statbotics EPA, and a provisional xP. Scouting values retain source-team/event, training and reliability filters and are narrowed to the requested event. Public-provider failures produce null provider values without hiding scouting data. Only public EPA is cached across callers.

The new version-1 `rawLovatScore` metric adds reported autonomous/teleop points and successful climb points before accuracy adjustment; existing metrics keep their semantics. Provisional xP is a 50/30/20 weighted mean of the latest three adjusted match scores, normalized when fewer are available. The response identifies `recent-three-adjusted-50-30-20-v1` and `provisionalXP: true`; it is not a published external rating.

Dashboard Team Lookup uses the raw Lovat score and the scope-filtered averages of total, autonomous, and teleoperated points. The overview service computes OPR from completed qualification alliance scores stored for the event. The fit returns no value for teams without a complete scored alliance. The existing adjusted Lovat, EPA, and provisional xP fields remain available to existing clients.

The Dashboard's session-authenticated `/v1/analysis/tournament/:event/average-score` and `/v1/analysis/tournament/:event/record` reads share the calculation used by the v2 event rankings. They return ordered competition ranks from completed qualification matches. Average Score uses official alliance scores. Record gives a tied match half a win. Surrogate slots are excluded, and teams without reliable eligible results keep a missing value.

Match responses expose total and autonomous alliance scores from the worker’s persisted `MatchAlliance.score` and `scoreBreakdown.totalAutoPoints` (with a legacy `autoPoints` fallback). Missing scores remain null, including before results. Autonomous metric detail responses retain auto paths and now also return metric result/history for the overview chart. No additional database migration is required.

### Figma dashboard follow-up (December 5, 2026)

Tournament metric rankings use eligible source-filtered reports for the selected event, preserve competition ties, and omit teams without samples. Match predictions include each robot's scored fuel. Qualification forecasts accept an optional pending match/outcome scenario without changing official results; schedule responses expose stored foul and tower scores, and breakdown rows retain report UUIDs.

Alliance strategy notes use dedicated verified-team read and lead/JWT write routes. Membership comes from the official match roster. Notes are shared only among the three alliance partners, with revision checks and transactional serialization. Deploy migration `20261205200000_alliance_notes` before the new API. Five whiteboard phases retain compatibility with existing three-phase plans. The Flutter client does not yet expose these new rewrite-only views.

Validation: API build, 51 unit tests, four disposable local database integration suites (including alliance privacy and revision conflicts), lint, formatting, and route inventory. Staging retains pre-existing legacy migration-history entries absent from this rewrite checkout; only the new additive constraint migration was pending and applied.
