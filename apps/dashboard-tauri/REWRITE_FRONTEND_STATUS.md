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

Individual flagged reports remain inspectable within source/training filters while staying excluded from team averages. Team Lookup reads use bounded concurrency and safe transient-read retries. Validation: 200 unit tests, zero Svelte diagnostics, staging production build, and 30 phone-sized browser cases covering scouting, assignments, Home, Team Lookup and Figma fidelity; API checks are recorded in PR 172.

## Detailed visual and statistics follow-up

The coverage legend now uses the exact Figma popover at 5749:7887. Matrix corners round to 7px; assignment markers follow the designed assigned/submitted states. The match-focus overlay has no extra title/actions, dismisses outside, and reuses the full designed match card with scouters, report counts and alliance rows. Assignment management opens directly in a standalone editor with a wand and fixed bottom save; automatic placement never duplicates a scouter within a shift.

Native team-card surfaces share brand gradients. Empty artwork has 40px top spacing. Whiteboards have all five primary swatches, a 16-color/custom palette, a continuous segment-aware eraser, an explicit exit and red/blue participant halos. Match pages crossfade alliance washes; Team Lookup sections animate and embed full schedule cards. Motion respects the device’s reduced-motion setting. Home uses the Flutter 122px no-more-upcoming-matches panel and exact wording.

Connected overview statistics come from the companion API: raw/adjusted scouting scores, TBA OPR, Statbotics EPA and an explicitly provisional recent-three-match xP. Official total/auto scores are served from stored match breakdowns, and autonomous history retains its auto paths. The current staging account’s event filter now includes 2026casnf. Production report refresh skipped all 476 existing reports. User-requested catalog cleanup removed 677 older staging events while preserving 367 current-season entries and all 520 current-season reports. Production remained read only.

Checks: 201 unit tests and 35 affected phone-sized browser cases pass, with zero Svelte diagnostics. The new UI workflows are intentionally Svelte rewrite additions; Flutter was used as the no-more-matches reference and has not adopted the new overview endpoint.

### December 5: match, metric, and whiteboard fidelity

Match views now use the Figma pre/post-match sections and role cards. The prediction bar uses the API probability for its width. Red originates on the left, blue on the right, and both paint the device safe area; strategy's purple wash also reaches the top. Displayed measurements, scores and percentages use one decimal; identifiers, counts and ranks remain integers.

Team lookup keeps metric labels on one line, adds event metric ranks, and has Figma metric comparison/chart and breakdown report views. Team match cards show robot names and official scores. Home match spacing is increased. The schedule legend is centered over a blurred backdrop. Whiteboards use Auto, Transition, Inactive, Active and Endgame thumbnails with the Figma field; existing Teleop drawings remain available as Active's fallback. Strategy notes show only the official alliance's teams and share via the API with partner teams.

Validation: zero Svelte diagnostics, 201 unit tests, production build, and 38 browser cases across the fidelity, scouting, team lookup, workspace, polish and match-fidelity suites. Screenshot checks cover pre/post matches, top gradients, five boards, their editor, and the centered legend. Connected metric detail and shared-note data use the new API routes; local database tests cover partner access, opponent isolation, stale revisions and scoped rankings. Flutter parity for these rewrite views is still pending. Draft PRs remain unmerged.

## Match and scouting polish

- Review the predicted rankings, predictor, alliance viewer, match reports, forms and scouting against the Lovat 2027 implementation frames. Connected mode shows unavailable values when their source supplies no data. Match scores and the alliance selector stay pinned while reports scroll.
- Strategy match plans are opened from the workspace team's event schedule. Each phase keeps its own drawings and marker positions. Admins edit plans. Other members can open the shared boards.
- Scouters can be added from the sticky roster action. Admins swipe a roster row to archive it and can restore it from Archived Scouters. Coverage shows one or two scout markers, or one marker with a count of additional scouters. Shift editors support pointer dragging and keyboard assignment.
- The web startup screen and iOS launch storyboard use the Collection splash asset. The web favicon and native app icon use the Lovat assets.

## Match focus and schedule follow-up

The match wash spans the phone viewport and both safe areas. Scouting match focus displays the selected match in a blurred modal with one close action. Shift edits open in a centered dialog and can add scouters directly to the unassigned pool. Match-form assignments show coverage and filterable schedule grids. Single response pages keep original answers and attachments. Quick Whiteboard opens the drawing field directly, and the larger launch art uses the original Collection asset.
