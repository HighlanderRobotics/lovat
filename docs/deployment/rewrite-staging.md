# Rewrite staging — December 5, 2026

The rewrite Dashboard and its API integration run in **lovat / staging** (`1902828c-65ae-455c-90c8-5a370b7cedab`). Production was not changed.

| Service | Public URL | Source | Successful deployment |
| --- | --- | --- | --- |
| Dashboard | https://lovat-dashboard-staging.up.railway.app | `jackshim/dashboard-home-integration` at `77174909` | `170f0c04-5d2c-411b-a0ca-8f2f54d84c05` |
| API | https://lovat-server-staging.up.railway.app | `jackshim/lvt-243-dashboard-api` at `deeebaba`, based on Rohan’s `1cc5a17a` | `782d268f-9e78-41fe-8316-891d2eb61141` |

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
