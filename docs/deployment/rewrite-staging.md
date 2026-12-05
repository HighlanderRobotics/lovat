# Rewrite staging — December 4, 2026

The Dashboard frontend and Rohan's replacement API are deployed in the existing **lovat / staging** environment (`1902828c-65ae-455c-90c8-5a370b7cedab`). Production was outside the applied plan.

| Service | Public URL | Deployed source | Deployment |
| --- | --- | --- | --- |
| Dashboard | https://lovat-dashboard-staging.up.railway.app | `jackshim/dashboard-home-integration` at `bc20e8ae` | `94ba5e05-befd-4d1c-ac59-f8309ea166ed` |
| API | https://lovat-server-staging.up.railway.app | `rohanseshan/lvt-243-ground-up-server-rewrite` at `1cc5a17a` | `33dfd9ba-5299-46a8-89c9-b13c2e69584a` |

Both deployments reached SUCCESS. The pinned IaC plan changed only the two application services: source branch/root, Dockerfile/watch paths, API start command and readiness endpoint. It contained no resource deletions or unrelated staged work. The existing domains and storage volumes were retained. The local Railway CLI was used because the connected Railway plugin exposed a different workspace/project.

## Staging configuration and data

The Dashboard build uses the explicit staging API and existing staging website URLs. The API uses `Postgres.DATABASE_PRIVATE_URL` and `Redis.REDIS_URL` reference variables from this environment, plus the `lovat:rewrite:staging:` Redis prefix. Its existing Auth0 tenant was retained; the replacement's required issuer and audience were configured. No secret values are checked in.

The staging database's public endpoint was verified distinct from production before applying these reviewed additive migrations from Rohan's branch:

- `20261113010000_add_api_outbox_and_analysis_revision`
- `20261113011000_scope_warning_threads_to_events`
- `20261115233000_add_versioned_game_reports`

All three applied successfully. Historical migration records outside the branch's checked-in history were retained. No reset, destructive schema operation or production migration was run. The other staging services were not redeployed as part of this rollout. Replacement outbox delivery remains disabled on the existing worker; its upgrade is separate work.

## Verification

- Dashboard `npm run check`: zero errors/warnings; `npm test`: 172 tests passed.
- Connected production and mock frontend builds passed. Native browser suite: 42 broad checks passed, including all 143 read-only Figma states, plus the final reload-recovery check passed after the last fix. Historical scene-prototype behavior tests are retained outside the native suite.
- Railway IaC typecheck and all nine configuration tests passed, including production contract preservation.
- Dashboard `/healthz`: 200. Hosted `/dashboard/strategy` deep link: 200.
- API `/health/live` and `/health/ready`: 200 with `status: ok`.
- Unauthenticated `/v1/manager/profile`: 401; no authentication bypass was introduced.
- CORS preflight from the staging Dashboard: 204 with its exact origin; an unrelated origin: 403 without an allow-origin header.
- A phone-sized browser reached the hosted Welcome/Sign in page with no browser errors. Interactive authenticated account flows were not exercised.
- The signed arm64 iOS debug build completed and installed successfully on Jack's iPhone 13 (`com.frc8033.lovatdashboard`), configured for the staging API. Initial automatic launch was blocked by the phone being locked.

Forms, shared strategy, atomic shift writes and other pending v2 operations remain explicitly device-local or unavailable on the current legacy-session connection. Hosting these clients does not claim completion of the pending resource APIs. No API implementation source was changed.

## Rollback

The pre-rewrite staging deployment IDs and source/build settings are recorded in [.railway/README.md](../../.railway/README.md). Restore the previous staging service configuration and an eligible retained deployment if rollback is needed. The applied additive database migrations do not require dropping data to run the old application. Recheck readiness and the public URLs after rollback. Do not apply the production graph as a staging rollback.

## Welcome and sign-in follow-up

The first native account requests were rejected with `ORIGIN_NOT_ALLOWED` before bearer-token authentication. Tauri HTTP 2.9 adds its webview Origin even through the Rust transport. Staging's exact CORS allowlist now includes the hosted Dashboard plus `tauri://localhost`, `http://tauri.localhost` and `https://tauri.localhost`; it does not admit arbitrary origins or `null`. Requests from the native origins now reach authentication (401 without a token), while an unrelated origin remains 403.

The browser client sends only the Authorization/Content-Type headers supported by the replacement API's preflight contract. Native requests retain their legacy client metadata. No backend implementation was changed.

The welcome page's extra outer gutters were removed and its title, image, button geometry and colors matched to Figma frame `5884:5608`. Interactive sign-in is now owned by the explicit Sign in/Create account action. Missing credentials, failed silent refresh and cancelled popups cannot trigger another login UI. Concurrent native refresh requests share one renewal. Profile errors retain their server message and can be retried without signing in again; onboarding completion opens the native Home route.

Frontend verification after this fix: clean typecheck, 181 unit tests, production build, and two connected-browser checks for Figma geometry and small-phone action visibility. Native authentication tests use deterministic provider/store mocks; a successful authenticated phone session still needs user verification.

## Source-team save correction

Authenticated native profile and registration-status reads succeeded, but source-team saves returned 400. The frontend sent `teams: null` for THIS_TEAM/ALL_TEAMS; the replacement API validates `teams` as an array before applying the mode. The client now sends `[]` when no explicit team list is needed, preserving specific-team lists and explicit empty selections. This remains compatible with the old server's mode handling. Source-team and source-tournament save errors retain the API's display message; the specific-team picker preserves selection for retry.

Verification: clean frontend typecheck, 186 unit tests including all three team modes, explicit empty selection, error propagation and the following tournament-save payload; staging-connected production build passed. No backend implementation or user preference was changed directly.

### Figma fidelity pass

The Dashboard follows the current Figma onboarding and application screens for headers, typography, field and radio-card dimensions, list gutters, compact match cards, navigation, source controls, account screens, form coverage/responses/settings, picklist rows, and strategy/whiteboard presentation. The onboarding source cards were replaced by the designed “Customize your data” introduction. Existing source preferences are preserved; the database's default all-source rules remain in effect for new users.

Original Figma illustrations and icons are local assets. The whiteboard uses the original field and palette assets with interactive drawing and team markers. Connected lookup now includes metric history, grouped notes, and correctly formatted breakdown percentages. Unavailable overview ratings and official scores remain explicitly unavailable.

Mock-only visual fixtures cover name and data-introduction screens. Three browser checks assert measured Figma coordinates and dimensions for onboarding, form creation, libraries, and Strategy. The full mock browser pass completed with 46 passing tests and two connected-only welcome checks skipped; all 186 unit tests passed. Connected lookup was separately exercised against the repository's synthetic API, including metric history, breakdown percentages, and note editing, without browser errors. These checks do not imply that missing API capabilities or real account writes have been supplied by the frontend.

The staging-connected production welcome checks also passed (2/2). After the final API-key dialog copy/field/icon refinements, all three targeted focus, routing, and one-time-secret checks passed. Svelte check reports zero errors and warnings. The API-key table uses the Figma relative-time and grouped-number formatting.

The final modal comparison corrected the overlay to Figma's 358px width, elevated placement, and 15px body type. A measured geometry check and the three focus/routing/secret checks passed together (4/4); tall dialogs retain viewport bounds and scrolling.
