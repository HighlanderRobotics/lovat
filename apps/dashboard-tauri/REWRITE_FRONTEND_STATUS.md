# Dashboard rewrite frontend

Continue on `jackshim/dashboard-home-integration`, based on the rewrite-plan branch. The backend remains Rohan's work. All changes are confined to this application.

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

- Forms, shared strategy plans, template publication and atomic standard shift saves run as **device drafts** until the corresponding resource APIs exist. They never claim to be synchronized.
- Official alliance selections/results are unavailable if the connected source does not supply them. Submission coverage does not invent report metrics, received timestamps or missed-report counts.
- Other-member rename/removal, support submission, and unsupported source-rule modes show an explicit unavailable state on the legacy connection. Existing own-name updates, promotion and account deletion use supported routes.
- Legacy report/team CSV exports work; team-and-match export requires its new endpoint. The demo exports submission evidence with unknown analytical values left blank.
- Models are read through existing prediction endpoints; demo predictions are labelled synthetic. Missing inputs/data remain unavailable. No API implementation or migrations are included.

The Flutter Dashboard has not been changed; these native Svelte flows are an intentional rewrite parity gap until the replacement is adopted. Collection/capture, ingestion, bracket, Sessions, MDEF and AnalysisStudio remain outside this frontend scope.
