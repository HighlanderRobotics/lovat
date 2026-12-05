# Dashboard rewrite frontend

Continue on `jackshim/dashboard-home-integration`, based on the rewrite-plan branch. The staging backend uses `jackshim/lvt-243-dashboard-api`, based on Rohan's rewrite. Its additive compatibility endpoints persist the existing Dashboard models; they do not implement the complete proposed `/v2/app` specification.

## Run

Use Node 22.20.0 and `npm ci`. `npm run dev:mock` starts the interactive synthetic Dashboard at http://127.0.0.1:1420. `npm run dev` uses the configured Lovat server. `npm run build:mock` makes a static demo; `npm run build` makes the connected application. Demo roles can be reviewed with `?role=member`; that parameter never overrides the API user's role.

## Implemented frontend

| Area              | Available flows                                                                                                                                                                                                                                                       |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home and events   | Event selection, complete roster search, next match, schedule, official rankings and alliance availability.                                                                                                                                                           |
| Teams and reports | Team metrics, breakdowns, notes, metric detail, match participants and report drilldown, report metrics and timeline. Connected mode uses authorized analysis endpoints; demo team lookup uses public fixtures.                                                       |
| Forms             | Library/search, all three targets, templates, all five question editors and interactive previews, versioned definitions, settings, duplicate/delete/export, historical response snapshots and photo viewing, void confirmation, team assignment and validated shifts. |
| Scouting          | Event coverage, accessible slot details and legend, scouter roster, received responses and filters, raw-report drilldown, an independent staged standard shift plan.                                                                                                  |
| Picklists         | Library, weighted creation, metric weights, per-team contribution, manual ordering with pointer/keyboard/buttons, reset, duplicate/delete/export, available legacy shared-list integration.                                                                           |
| Strategy          | Event match plans, next-match entry, notes, independent phase boards, normalized drawing and team positions, undo/redo/eraser, private Quick Whiteboard, predictor, alliance viewer and predicted-rank availability.                                                  |
| Settings          | Personal source rules and catalog search, event selection, profiles, members/promotion, team email verification states, key create/rename/revoke, one-time secret display, CSV export, durable contact draft and logout.                                              |
| Access and drafts | Admin/Member affordances and live mutation checks; account-partitioned local drafts, validation, retry and explicit local/unavailable feedback.                                                                                                                       |

## API integration boundaries

The inspected branches are `origin/rohanseshan/lvt-243-ground-up-server-rewrite` and `origin/rohanseshan/lvt-243-specification-api`. The existing configured session uses legacy `/v1` routes. The newer `/v2/app` bootstrap and preferences require the new session contract; feature endpoints for the rewrite are still pending.

- Forms, templates and Strategy plans synchronize individual team-scoped documents through conditional API writes. Failed or conflicting commands retain account-scoped drafts and their original retry key/base revision. After a reload, pending changes require review and an explicit save. Standard event shift plans save atomically against the previously read schedule hash.
- Official alliance selections/results are unavailable if the connected source does not supply them. Submission coverage does not invent report metrics, received timestamps or missed-report counts.
- Member rename/removal and exact INCLUDE/EXCLUDE source rules use scoped compatibility endpoints. Support submission remains explicitly unavailable; drafts are retained. Existing own-name updates, promotion and account deletion continue to use supported routes.
- Report, team and team-and-match CSV exports use authenticated, source-scoped API endpoints. The demo exports submission evidence with unknown analytical values left blank.
- Models are read through existing prediction endpoints; demo predictions are labelled synthetic. Missing inputs/data remain unavailable. The companion API branch contains the tested additive resource migration and deterministic staging seeds.

The Flutter Dashboard has not been changed; these native Svelte flows are an intentional rewrite parity gap until the replacement is adopted. Collection/capture, ingestion, bracket, Sessions, MDEF and AnalysisStudio remain outside this frontend scope.

## December 5 integration

The native navigation dock is 61px tall; the viewport reserves the device bottom safe area once. Empty states use the original Figma plants/windows asset at 341 × 125 with its intended title/body treatment, including legacy Team Lookup empty states.

The backend seed launcher verifies the Lovat project and staging database endpoint before importing 2026 official event data and adding labeled examples for `2026casnf`. The examples cover standard scouting, Forms/responses, a template, a Strategy board and a manual picklist.

## Touch and gradient polish

Empty artwork has 20px of top spacing. Team cards use the legacy FRC Colors primary-color blend and avatar tile. Member/profile washes include the top safe area. Manual picklists support touch drag handles, edge scrolling, cancellation and persisted selection/order across reloads. The focused polish/Figma/workspace browser run passes 19 checks; 195 unit tests pass.

Staging contains team 8033’s 476 production reports and 14,996 events at `2026casnf`, copied through the guarded read-only production tool in the companion API branch. The 36 earlier synthetic reports remain as training fixtures, excluded from normal analysis. Production data is never bundled with the app or committed to the repository.

## Schedule and scouting follow-up

Coverage groups use the actual production shift ranges rather than fixed 12-match chunks. Each station shows up to two alliance-colored submission markers and a remaining count. Holding a row opens its match card over a blurred backdrop; the legend uses Figma’s exact 18px information asset. Staging’s eight `2026casnf` shifts and 17 scouters match production, verified through the read-only copy tool.

Pit assignment boards start with explicitly selected roster members and retain that selection across reloads, with drag/drop assignment and team-scoped server validation. Member/profile color reaches the document and native top surface. Completed-event Home keeps the last match and a separate no-upcoming card.

Individual flagged reports remain inspectable within source/training filters while staying excluded from team averages. Team Lookup reads use bounded concurrency and safe transient-read retries. Validation: 200 unit tests, zero Svelte diagnostics, staging production build, and 26 phone-sized browser cases covering scouting, assignments, Home, Team Lookup and Figma fidelity; API checks are recorded in PR 172.
