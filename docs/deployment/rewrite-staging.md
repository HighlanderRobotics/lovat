# Rewrite staging — December 5, 2026

The rewrite Dashboard and its API integration run in **lovat / staging** (`1902828c-65ae-455c-90c8-5a370b7cedab`). Production was not changed.

| Service | Public URL | Source | Successful deployment |
| --- | --- | --- | --- |
| Dashboard | https://lovat-dashboard-staging.up.railway.app | `jackshim/dashboard-home-integration` at `05544204` | `05e321c9-3da2-45bb-8399-2a3183164309` |
| API | https://lovat-server-staging.up.railway.app | `jackshim/lvt-243-dashboard-api` at `03e931a9`, based on Rohan’s `1cc5a17a` | `00fd4352-59dc-4195-90e5-15b70e009bdf` |

The reviewed December 5 IaC plan changed only the staging API source branch. Its application succeeded with no other changes or diagnostics. Existing domains, volumes, production settings, Auth0 tenant and exact origin allowlist were retained. The CLI was used because the connected Railway plugin exposes a different workspace.

## Configuration and migrations

The Dashboard uses the explicit staging API and staging website. The API uses this environment’s `Postgres.DATABASE_PRIVATE_URL`, `Redis.REDIS_URL` and `lovat:rewrite:staging:` prefix. Credentials are not stored in the repository or test output.

The staging public database endpoint was compared with production before applying these additive migrations:

- `20261113010000_add_api_outbox_and_analysis_revision`
- `20261113011000_scope_warning_threads_to_events`
- `20261115233000_add_versioned_game_reports`
- `20261205160000_dashboard_resources`

All applied successfully. Historical migration records were retained. No reset, destructive schema operation or production migration ran. The existing worker was not redeployed, and replacement outbox delivery remains disabled pending its separate rollout.

## Dashboard API integration

Shared Forms, templates and Strategy documents now persist through team-scoped compatibility endpoints with conditional revisions, immutable snapshots and idempotent retry receipts. Members can read authorized shared resources; only current Admins can write. Private boards retain owner restrictions. Conflicts preserve the latest account-scoped device draft and require explicit review/retry. Member rename/removal, exact INCLUDE/EXCLUDE source rules, atomic standard shift-plan saves and team/match CSV export are connected.

These endpoints support the current Svelte models. They do not complete the proposed 108-operation `/v2/app` specification. Dedicated response/media contracts, retention, support delivery and production qualification remain separate work. Flutter has not adopted the new compatibility endpoints.

## 2026 examples

The seed launcher in API PR #172 verifies the linked Lovat project, selects staging explicitly and compares its database endpoint against production before running. Repeated runs preserve existing records and use deterministic IDs. It creates no notification effects and is never a startup hook.

- 361 official 2026 tournaments.
- `2026casnf`: 38 official teams and 91 completed official matches.
- Six explicitly named example scouts and 36 synthetic scouting reports for team 8033, now retained as training fixtures.
- Three example forms with 12 synthetic responses, one template, one shared Strategy board and one manual picklist.

A guarded, explicitly read-only production connection copied team 8033’s 476 non-training `2026casnf` reports and 14,996 events into staging. In-memory hashes confirm report/event contents match production. Ownership, IDs and reliability are preserved; 421 copied reports are eligible for normal analysis, representing 399 team/match groups verified through the live scoped export. The earlier 36 synthetic reports are all training fixtures and are excluded from normal analysis. No reliability filter or existing user source preference was changed. Accounts and credentials were not copied, and notifications were not enqueued. Rerunning the copy skipped all 476 reports; dry-run preflight passes.

## Verification

- Dashboard check: zero errors/warnings; 195 unit tests pass.
- Mock browser suite: 49 pass, two connected-only welcome checks skipped. New checks verify the original 341 × 125 Figma empty-state artwork and one bottom-safe-area reservation for navigation.
- Staging-configured production and signed arm64 iOS builds pass; code signature verification passes. Final app installed on Jack’s paired iPhone 13 (installation sequence 2592; automatic launch blocked by the locked phone).
- API build, lint, formatting and legacy inventory checks pass; 46 unit/HTTP tests and three disposable-PostgreSQL integration suites pass.
- Integration tests cover current roles, tenant boundaries, concurrent receipts, stale revisions, source rules, last-Admin protection and atomic schedule conflicts/rollback.
- Worker typecheck and all nine Railway configuration tests pass. Repository structure passes in the clean API checkout; the native checkout’s ignored Swift dependency `.git` directories trigger the broad structure check.
- Live API serves three forms/12 responses, one template, one Strategy plan and exact source rules. Temporary verification credentials/identities were removed. API keys cannot mutate shared resources.
- API readiness and Dashboard health return 200. Hosted Forms navigation returns 200 with the browser’s HTML Accept header.
- Conditional-save CORS preflight returns 204 for the exact hosted origin and supports If-Match/Idempotency-Key. The hosted artwork hash matches the checked-in Figma asset.

Authenticated interactive phone flows still require user observation; synthetic identities, scoped API-key reads and browser fixtures do not establish complete Auth0 or production qualification.

## Review and rollback

Dashboard draft PR: https://github.com/HighlanderRobotics/lovat/pull/171. API draft PR: https://github.com/HighlanderRobotics/lovat/pull/172, stacked on Rohan’s rewrite. Neither was merged.

The pre-rewrite staging settings and deployment references remain in [.railway/README.md](../../.railway/README.md). Restore the previous staging source/settings and a retained deployment to roll back application traffic; additive database tables need not be dropped. Recheck readiness and public URLs. Never apply the production graph as a staging rollback.

## Tournament picker follow-up

The API defaults to the oldest 100 catalog entries. Default picker reads now fetch all bounded 500-event pages before global sorting, so the first 2024 page cannot hide 2026 events. Explicitly paginated callers retain their requested page. Empty pages before the reported count fail visibly instead of caching a partial catalog. Live authenticated verification fetched 1,044 events across three pages, including `2026casnf`; 367 keys start with 2026 because six older staging fixtures coexist with the 361 imported official tournaments. Three new regression tests pass. The updated signed app was installed and launched on the paired phone.

## Card gradients, touch sorting and top wash

Empty-state artwork sits 20px lower. Home team cards reuse the legacy Dashboard’s cached FRC primary color blended at 45% into `#292929`, with its primary-color avatar tile. The member/profile purple wash extends through the top safe area. Unlocked Admin picklists have touch drag handles with stable table capture, edge scrolling, cancellation restoration and saved selection/order recovery. Other roles retain read-only access.

The current polish/Figma/workspace browser run passed 19 checks. The final focused three passed again after formatting and cancellation coverage; touch input tests verify reorder, reload and cancellation. Dashboard check reports zero errors/warnings and all 195 unit tests pass. The connected production build and final signed iPhone build succeeded. Both staging health endpoints return 200.


## Schedule, pit scouting and report follow-up

The deployed schedule uses actual shift boundaries, two alliance-colored coverage markers plus a remainder count, a held-row match preview with background blur, and the exact 18px Figma information icon. Staging’s eight shift ranges (Q1–8, Q9–17, Q18–30, Q31–44, Q45–55, Q56–66, Q67–76, Q77) and 17 scouters hash-match production on a read-only dry run.

Pit assignment boards use explicitly selected roster members and support drag/drop and saved selection/assignment reloads. The profile/member purple reaches the document/native top surface. Home retains the last completed match and a no-upcoming card. Team Lookup bounds parallel reads below the API admission limit and handles empty-team responses. Flagged individual report details/timelines remain inspectable within existing source/training boundaries while staying excluded from aggregate analysis.

Dashboard validation: zero Svelte diagnostics, 200 unit tests, connected production build, and 30 phone-sized browser cases. API build/lint/format/inventory, 46 unit tests and three disposable-Postgres integration suites pass. Live reads verify all six Team Lookup sections, regular/flagged report details and timelines, and all eight shifts; temporary staging identities/keys were removed. Both staging health checks return 200.

The signed arm64 iOS build and IPA export succeeded after clearing regenerable build caches to recover disk space. Signature verification passes. The updated app is installed on the paired iPhone 13 (installation sequence 2600). Automatic launch was denied because the phone is locked; authenticated on-device interaction still requires user observation.


## Exact visuals, current-season catalog and overview statistics

The current rollout uses the exact 320px Figma coverage popover (5749:7887), 7px matrix corners, the complete match card over a blurred background, and outside-tap focus dismissal. The extra focus title/actions and single-slot overview are removed. Assignment editing is a standalone page with a top-right wand and a fixed bottom save; the wand respects distinct simultaneous stations. Team cards share brand gradients. Empty artwork has 40px top spacing. The Home end state mirrors the Flutter 122px panel and exact wording.

Whiteboards include the five primary swatches, a full 16-color/custom palette, a segment-aware continuous eraser, an exit button and alliance halos. Team Lookup sections animate and embed designed match schedule cards; match-page alliance washes crossfade. Motion respects reduced-motion preferences.

The current staging account’s event INCLUDE list had excluded 2026casnf. That event was added without replacing other preferences. The guarded production copy confirmed all 476 source reports were already present. At the user’s request, 677 non-2026 staging events were deleted in a verified staging-only transaction; 367 current-season events and all 520 current-season reports were preserved. A live catalog read verifies every remaining key starts with 2026. Production remained read only.

Overview values are now real source-filtered raw/accuracy-adjusted scouting scores, TBA OPR and Statbotics EPA. The user-approved provisional xP weights the most recent three adjusted match scores 50/30/20 and normalizes shorter histories; its API response identifies the provisional method. Official total/autonomous scores are served from the worker’s persisted score breakdowns. The correct 2026 field is totalAutoPoints. Auto metric details retain paths and now expose result/history.

Final validation: zero Svelte errors/warnings, 201 frontend unit tests, 35 affected browser cases, staging production build, signed arm64 iOS build, signature verification and IPA export. API build/lint/format/inventory, 50 unit/HTTP tests and three disposable-Postgres suites pass. Own-account live checks return all five overview values, eight auto paths/seven match points, and 182 autonomous scores across 91 matches. Temporary verification keys were removed and the disposable database is stopped.

Both staging services report successful deployments and return 200 health checks. The current app was installed on the paired iPhone 13 (installation sequence 2608) and launched successfully. Authenticated interactive phone flows still require user observation; launching does not establish full production qualification. Draft PRs 171/172 remain unmerged.

December 5 fidelity follow-up: deploy API `f430d34d` (including additive migration `20261205200000_alliance_notes`) before this dashboard revision. The migration adds the dedicated alliance-note resource kind; generic workspace routes still reject it. No production database changes were made. The dashboard consumes new metric-ranking, scored-fuel, alliance-note and stored score-component responses and accepts all five whiteboard phases.
