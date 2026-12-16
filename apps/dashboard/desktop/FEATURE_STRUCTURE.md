# Adding Dashboard features

The rewrite uses Svelte 5, TypeScript, Magnolia UI v2, SvelteKit/Vite, and Tauri 2.
The interactive mock and authenticated client have separate state and persistence.
Mock behavior does not imply a server endpoint or change Flutter's contracts.

## Ownership

```text
src/lib/
  app/
    DashboardApp.svelte       browser lifecycle, readiness, persistent docks
    routing/routes.ts        typed route names, canonical paths, parents, tabs
    routing/history.ts       history reuse and navbar direction
    actions.ts               typed action union, context, dispatcher
    screens.ts               native feature-page registry
    session.svelte.ts        composes feature stores and shared selection state
  features/
    questions/               draft model, validation, editor, store, actions
    forms/                   form kind, tabs, form-level actions
    assignments/             team model, drag/drop, scouter picker, store, actions
    api-keys/                record model, table, selection, mutations, actions
    members/                 active member, promotion state and actions
    settings/                source summaries and apply action
    scouting/                match filters and filter controls
  shared/
    components/              general input components
    forms/                   submission lifecycle and notices
    loading/                 asset readiness, splash, skeletons, retry
  design/                    reference fixtures and compatibility adapters only
```

Feature components receive their own store or explicit props/callbacks. Stores
own mutations; actions coordinate navigation and submissions. The application
session composes stores rather than duplicating their data. Shared selection
and field bindings allow the reference renderer to retain edits across related
prototype states. Add new domain state to its feature store rather than the
session or the recursive renderer.

## Routes and actions

Use `RouteName` and `routePath` from `app/routing/routes.ts`. For example,
`forms.questions` resolves to `/dashboard/forms/questions`, and `apiKeys.list`
resolves to `/dashboard/api-keys`. Parents, selection scopes, search variants,
form tabs, and navbar ownership are registered centrally. Browser history stores
route names. Modal actions replace the current entry and preserve their origin;
form tabs replace the entry; Back restores the previous page; revisiting a page
reuses its existing entry. Navbar motion follows the declared tab order.

Use typed actions for behavior, not button text or source node IDs:

```ts
onaction({ type: 'questions.create' });
onaction({ type: 'forms.tab', tab: 'Responses' });
onaction({ type: 'navigation.open', route: 'members.list' });
```

Each feature exports an action union and handler from its `actions.ts`.
`app/actions.ts` combines them and provides a narrow context: the session,
current route, modal origin, navigation, notices, and validated submission.
Views need not know browser-history details. Mutation rules belong in the
feature's store or pure model. `Submission.run` validates before saving,
prevents duplicate saves, retains drafts on failure, and supports retry.

## Add a feature

1. Create `features/<feature>/model.ts`, `store.svelte.ts`, its page/component,
   and `actions.ts` as needed. Reuse Magnolia v2 controls and shared submission
   and loading components. Keep domain parsing/validation pure when possible.
2. Add its named route and definition to `app/routing/routes.ts`. Set a canonical
   `/dashboard/...` path and a sensible parent. Add selection scope, `viewOf`,
   `formTab`, or navbar `tab` metadata only when applicable.
3. Register a Svelte page in `app/screens.ts`. Its props are `FeaturePageProps`:
   `session`, `route`, and `onaction`. Native pages need no Figma ID, manifest,
   scene JSON, or renderer flags. `QuestionPage.svelte` is a working example.
   A conditional `when` supports migrating one reference view at a time. An
   optional `preload` can prepare a new native page before it is revealed.
4. Add the feature's action union/handler to `app/actions.ts`. Dispatch actions
   from the view. Put API persistence behind a service callback using the
   existing authenticated client; keep mock mutations explicitly local.
5. Add tests for meaningful domain rules and a browser journey using canonical
   paths and accessible controls. Check Back/cancel, invalid input, failed saves,
   and loading when they apply. Run the checks below, fetch the shared branch,
   and merge other contributors' changes before pushing without force.

## `/v2/app` foundations

`contracts/` holds framework-neutral shared rules from the rewrite specification
(`docs/rewrite` on `jackshim415/server-dashboard-rewrite-spec`): admin/member
roles and the capability matrix (`roles.ts`), legacy-compatible
`teamSourceRule`/`tournamentSourceRule` parsing and resolution
(`sourceRules.ts`), success envelopes and problem documents (`http.ts`),
discriminated page state (`viewState.ts`), and the 108-operation registry
(`operations.ts`). `api/v2/client.ts` implements the shared HTTP conventions, and
`api/v2/outbox.ts` implements offline replay. Neither imports Svelte, Tauri or
storage; inject `fetch`, credentials and stores at startup. The `/v2/app` server
does not exist yet, so no page uses these modules. Existing pages still use the
`/v1` client in `api/client.ts`.

## Figma adapter boundary

`design/frame-map.json` is the only route-to-frame map. `references.ts` resolves
legacy aliases and `/design/5775-...` review links into named routes. Those links
and `data-frame`/`data-figma-node` attributes remain for visual QA. Internal
navigation emits canonical paths. The 104 reference states include dialogs and
success variants; they are not 104 independent product features.

`design/behaviors.ts` annotates source geometry and controls;
`design/runtime.svelte.ts` hydrates the fixtures into feature-owned state;
`design/actions.ts` translates reference component names/labels into typed
product actions. Figma-specific node matching stays here. New native features
must not add source IDs or import `design/` modules. Reference fixture extraction
for API keys and assignments also stays in this boundary; their feature models
do not depend on the source tree.

## Verification

```sh
npm run format:rewrite:check
npm run check
npm test
npm run build
npm run test:e2e
```

`npm run format:rewrite` applies the pinned Prettier/Svelte formatter to the
rewrite modules and this guide. It excludes immutable scene JSON, generated
native output, and the unrelated authenticated client. The Tauri web CI job runs
formatting, type checks, unit tests, the ordinary web build, and mock browser
journeys. No Rust code changed in this refactor.

Unit checks enforce unique canonical paths, valid parents, reference-link
compatibility, and no Figma IDs in application/feature/shared code. Browser
coverage retains every reference state and checks selections, editing, dialogs,
Back, motion, loading, mobile geometry, and named-route journeys. Native iPhone
keyboard appearance still needs a device check; Chromium cannot prove it.

## Current limits

The rewrite now has a feature-first structure, typed routes/actions, independent
feature stores, a native-page extension path, and automated boundaries. This
makes adding a feature substantially more predictable. The remaining legacy
coupling is concentrated in the reference adapter: raw style strings, source
labels, and optional renderer flags still serve existing Figma fixtures. Migrate
those views to registered native components as features become API-backed.

Mock stores are session-local and reset on reload. API-backed state and durable
persistence remain separate work. Existing `api/`, `auth/`, `models/`, and
`components/` still support the authenticated client and have not been migrated
by this change. The monorepo retains multiple app frameworks and toolchains.

The root structure checker can report nested `.git` directories inside ignored
Tauri `target/**/swift-rs/**/checkouts` dependencies after native builds. These
are generated checkouts, not tracked nested apps; this refactor does not remove
them or change that repository-wide checker.

## Motion conventions

`shared/motion/tabFocus.ts` owns one highlight per tab group. The bottom navbar keeps its original appearance and DOM identity during page
navigation. Form, question, and ranking tab groups retain their last highlight
position when a page remounts. Geometry uses
local layout coordinates, so viewport scaling does not shift the highlight.
Selection, focus, and keyboard outlines remain separate from navigation actions.

Use `tabFocus` with a stable group key, selected value, and `nav` or `tabs` variant;
mark each tab with `data-motion-tab`. It measures the real controls and responds
to resizing rather than assuming equal tab widths. The reference adapter adds
these annotations to existing fixtures. Native question tabs use the same helper.

`shared/motion/collapse.ts` animates existing section boxes without adding layout
wrappers. It cancels interrupted animations and restores their normal geometry.
`shared/motion/motion.css` provides short dialog/menu entrances, selection colour
transitions, and press feedback. Preserve dock visibility and avoid animating
whole bottom bars. Reduced-motion preferences disable decorative transitions and
make section changes immediate; the existing directional page swipe also respects
that preference. These UI refinements apply to the Svelte rewrite.

## Loading and refresh

Startup uses the Collection splash. After startup, preloading keeps the current
screen interactive and shows a slim progress indicator after a short delay.
A failed navigation can retry the same route with its original parameters.
Page animations affect content only, and Back restores scroll by route and
query. The outgoing page keeps its scroll position during the transition.

Use section-shaped skeletons for a first data load, keep loaded content during
refresh, and show empty states only after a successful response. Schedule
consumers share an in-flight request for the active event. A response from an
earlier event cannot update the current schedule. These presentation changes
apply to the Svelte Dashboard. Flutter has its own navigation and loading UI.

## Home search

In the rewrite mock, Home suggests teams by number or name using the Official
Rank rows from Teams. The local roster contains all 38 teams from the 2026
San Francisco event and the existing Las Vegas example, team 7426. The overlay
keeps the user on Home while they type. Selecting a suggestion opens Team Lookup.
This change applies to the Svelte rewrite.

## Team Lookup

The rewrite registers Team Lookup under `/dashboard/team-lookup`. The team lookup
feature reads a typed data set containing source scopes, season definitions,
reports, and robot photos keyed by team, season, and build. The local demo data
can be replaced at the store boundary. Overview and detail pages share the same
scoped calculations, and report links identify a specific report within that scope.

### Public competition snapshot

The default lookup uses checked-in qualification results, official ranks, and
qualification records from The Blue Alliance's [2026 San Francisco event](https://www.thebluealliance.com/event/2026casnf)
and [2026 Las Vegas Regional](https://www.thebluealliance.com/event/2026nvlv).
The match score CSV and standings export are bundled under
`src/lib/features/team-lookup/data`. Score tiles average the published alliance
totals per qualification and rank within the selected event. The Teams list's
Average Score tab uses the published ranking-table average. Match details link
back to the original TBA result. Private notes, pit responses, and robot-level
metrics are unavailable in the public snapshot. The design fixtures remain
available through the explicit `regional`, `practice`, and `archive` demo scopes.

`static/team-logos` uses The Blue Alliance's team avatars in the Teams list
and Team Lookup identity row, with older verified avatars where the latest
season has none. Missing avatars use a neutral slot. `data/logo-seasons.json`
records the season for each downloaded logo.

`static/robot-photos` bundles the event images and additional 2026 team
gallery photos. The hero includes previous and next controls when several
photos are available. `data/season-media.json` records those image sources.
Team 7426's image comes from the [FUN Robotics Network robot video](https://www.youtube.com/watch?v=Lyaplda9sNw).
Teams with no photo use the compact header.

## Rankings integration slice

The native Rankings page is registered for the existing official, score, record,
and search routes. It reads `DashboardDataSource.listStandings` and the active
session event, with event-scoped scroll restoration, shared search state, team
lookup navigation, and a refresh that preserves loaded rows on failure. A refresh
for an older event cannot replace the active event's rows.

`features/rankings/model.ts` is a compatibility projection until the planned
`events.rankings` endpoint supplies ordered, revisioned views. Official provider
ranks remain intact. Derived modes use competition ranks and team-number tie
ordering; filtering does not recalculate rank. Record mode explicitly uses wins
per played game, calculated from W-L-T. Missing/unplayed values remain missing;
zero average scores are valid. The current legacy API adapter supplies neither
average scores nor records, so those modes show unavailable copy rather than demo
values. Computed eligibility, update-time provenance, server pagination, durable
cache/offline behavior and the new event-scoped URLs remain integration work.

Plan source: `jackshim415/server-dashboard-rewrite-spec`,
`docs/rewrite/README.md` and `docs/rewrite/pages/home-and-events.md` (draft 3).
The plan is a separate integration milestone; this slice does not declare LVT-398
or the full rewrite complete and changes no shipping Flutter contracts.

## Home integration slice

`features/home/HomePage.svelte` registers Home and its existing search entry.
It reads the shared event context, presents confirmed live play separately from
unconfirmed scheduled matches, and shows explicit missing-team, no-next-match,
unpublished-ranking and no-tournament states. Its full event directory comes
from `DashboardDataSource.listTeams`, independently of rankings. Search uses the
shared `TeamRow`/`TeamIdentity`, normalizes names, prioritizes exact team numbers,
and supports clear, cancel, Escape and arrow/Enter selection without creating a
results route. Directory failures never claim there are no matching teams.
Complete previously loaded directories remain usable after a directory refresh
failure. Match cards link to the existing Schedule, focused by opaque match key;
full match detail integration remains separate work.

Shared event reads commit together and carry a selection generation. Bootstrap,
refresh, schedule and status responses from superseded selections cannot overwrite
the current event. Home retains loaded content during refresh failure, and
restores event-specific scroll on return. The session serializes tournament
selection writes. This is an in-memory frontend boundary; persistent offline
storage, server revision propagation and telemetry remain follow-up work.

### API branch inspected (read only)

Implementation follows the available routes on
`rohanseshan/lvt-243-ground-up-server-rewrite` at `1cc5a17a`:
`apps/api/src/services/catalog.ts` provides the session-authorized event roster
(`GET /v1/manager/tournament/:tournament/teams`, capped at 1000 without a cursor);
`services/events.ts` provides rankedTeams and team-verified matches. The client
refuses to claim a complete directory at the cap and does not call the verified
match endpoint for an account with no team. RankedTeams can be empty while the
roster still contains teams. The legacy finished boolean does not confirm live
play, so Home labels the first unfinished match as scheduled.

Also inspected `rohanseshan/lvt-243-specification-api` at `ccb695e3`:
`docs/rewrite/implementation-status.json` marks `events.home`, `events.teams`,
`events.matches` and `events.rankings` as pending. The current frontend therefore
uses implemented compatibility reads through the existing signed-in client,
without inventing an event API or redirecting production traffic. Every change
in this slice stays in `apps/dashboard/desktop`; neither API branch is modified.
The shipping Flutter app retains its current Home behavior until migration.

### Home and Rankings

The Matches heading opens the schedule. Individual match cards link to their preview or results. Home reserves the dock height below its scroll area.

The Rankings tabs replace the current history entry. Official Rank uses provider standings. Average Score and Record use the qualification rankings compatibility reads and share computation with the v2 event-ranking modes. The Flutter Dashboard retains its existing Rankings presentation.

### Strategy and scoring

Quick Whiteboards are temporary, open as a blank canvas, and stay outside the strategy workspace sync. Match boards still use the existing local draft and conditional save flow.

Team Lookup Overview renders the event OPR calculated by the API and the scope-filtered Lovat scouting averages. These changes are specific to the Svelte rewrite. The Flutter Dashboard still uses its existing strategy and score presentation.

### Dashboard session and scouting polish

Returning registered accounts skip data-source setup. Signing out returns to the app entry point, and a rejected session opens the sign-in screen from protected pages.

Scouting links to the legacy QR scanner. Scouter rows offer rename and archive actions. Report flags use the existing server flag writer and a session-scoped read. Favorite teams appear in Home search and are stored on this device by account.

The Alliances screen reads official selections, plus playoff matches from the schedule. Strategy resumes queued match-board saves and preserves the local draft if a sync fails. Match whiteboards seed both alliances, including when opening older boards with stored positions for only one side.

Favorite teams stay in account-scoped device preferences after sign-out and appear when Home search opens. `TeamLogo` renders a numbered gray tile for missing or broken logos. Team Lookup match cards use the schedule's scores, status and ranking bonuses. Each shift editor starts with an empty unassigned pool and retains the shift’s existing station assignments.
