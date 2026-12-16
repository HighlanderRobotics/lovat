# Team Lookup

Status: proposed mobile implementation, based on the current Magnolia v2 frames. Team Lookup is one persistent team context with Overview, Data, and Matches tabs. Data selects a source, then reuses numeric, categorical, note, and media presentations. It is not an Analysis Studio or metric-authoring interface.

## Design map

| Surface | Figma evidence |
| --- | --- |
| Overview | [5807:4478](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5807-4478) |
| Lovat Metrics | [5796:4369](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5796-4369) |
| Lovat Breakdowns | [5796:4597](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5796-4597) |
| Notes | [5796:4888](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5796-4888) |
| Numeric detail | [5796:5427](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5796-5427) |
| Categorical detail | [5796:5842](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5796-5842) |
| Form, single response | [5796:5295](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5796-5295) |
| Form, multiple responses | [5803:6556](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5803-6556) |
| Matches | [5810:10281](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5810-10281); this frame is historically mislabeled as Forms |
| No notes, metrics, breakdowns, form responses, or matches | [5810:10160](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5810-10160), [5815:11668](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5815-11668), [5815:11715](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5815-11715), [5815:11762](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5815-11762), [5815:11807](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5815-11807) |
| Overview without available information | [5816:11851](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5816-11851); historical Matches name does not change its visible content |

The game-specific labels and sample values in these frames are illustrative data, not the 2027 scoring rules. The numeric detail example also contains inconsistent displayed arithmetic; production computes the difference from unrounded values and formats it once, rather than copying the sample numbers.

## Team identity, navigation, and scope

**Base route:** `/dashboard/team/:teamId`. Subroutes use `/overview`, `/data`, `/metrics/:metricId`, `/breakdowns/:metricId`, `/notes`, `/forms/:formId`, and `/matches`. A route may be encoded as nested navigation state on native clients, but incoming links and back behavior must resolve to the same state.

A competition team is the stable organization. A robot build is a season-specific robot identity, and an event participant links a team/build to an event. Report ownership belongs to a workspace. These are distinct keys even when their display numbers happen to match. The rewrite must not join old observations for one build into another build merely because both belong to team 8033. Identity resolution is a backend/data migration concern; no new robot-management page is introduced here.

Enter from Home, Rankings, a match participant, Picklists, or existing navigation. Carry season, event scope, authorized source selection, and optional robot build. Default to the active event when appropriate. Save the selected main tab, Data source, inner tab, scroll position, and chart selection per team and scope. Opening a report and returning must restore them. Changing the scope updates counts, summaries, rank populations, and chart data together. Never leave the old event's rank beside a new event's graph.

Use the full team photo on Overview and compact identity on Data and Matches. The identity header exposes team number, name, event rank/record when available, and the designed favorite action where present. A media failure must not collapse the layout. The shared media layer receives a `mediaId`; page responses do not cache temporary signed URLs as durable identity.

## Overview

### Content and user flow

1. Render team identity and the selected event's official rank and W-L-T record. No events selected means a season summary, explicitly labeled; a rank is always tied to a population and event or season scope.
2. Show the designed cards for Raw Lovat Score, Adjusted Lovat Score, OPR, EPA, and xP. Each card has a unit, availability, rank when meaningful, source, and timestamp accessible through the shared metric information treatment.
3. Render History as short, source-grounded cached prose. The prior user requirement calls for an AI overview, but the frame itself only labels this section “History.” Do not silently claim human authorship. Generated content records its generation date and source references; a page load never calls a model. If no grounded summary exists, use an unavailable treatment rather than fabricate awards or team history.
4. Render Match Scores with Total, Tele, and Auto series from the same selected scoring definition and report scope. Selecting a plotted match exposes its exact value and label, then opens the existing match route. Do not mix an alliance score series with robot contribution series under one unlabeled axis.

Raw Lovat scoring and adjusted scoring have separate metric IDs and versioned definitions. The adjustment must reproduce an approved calculation on historical fixtures; this specification does not invent a formula. A definition unavailable for a season returns `unsupported` or `pending`, not an assumed copy of raw scoring. OPR, EPA, and xP remain source-specific values and must not be presented as interchangeable units or rankings. Provider data is ingested in the background and served from local projections, never fetched directly by the mobile page.

Use partial rendering: a missing photo, absent EPA, or unavailable history must not hide the valid rank and match graph. The fully empty design is appropriate only when the selected scope provides no useful team information beyond identity. Explain filtered absence separately from a nonexistent team.

**APIs:** `team.overview`; `team.favorite.set` only for the existing favorite control. The Overview projection includes all above-the-fold summaries and the initial chart, with per-section status. See [Team API](../api/team.md).

## Data: Lovat Metrics

**Flow:** Data → source selector → Lovat Match Scouting → Metrics. The source label includes the accessible report count, such as the sample “7 reports.” That count is not the number of distinct robot matches; expose both in the model and metric information.

Render the designed section grouping from a typed, versioned TypeScript season registry. The current frame includes Scoring, Hub, Feeding, Driving and Defense, and Other. Registry descriptors supply labels, units, precision, better-value direction, category order, accepted input fields, and applicable detail renderer. For a new season, updating these descriptors and tested computations should not require rebuilding this page's layout. This is ordinary application configuration; MDEF parsing, user formulas, and Studio remain excluded.

Metric cards have stable IDs and consistent number formatting. Do not show `NaN`, infinity, a literal null, or zero for unavailable data. A measured zero remains visible. Percentages use a declared denominator, and rate calculations define their time interval. Samples excluded for invalid or missing inputs are counted. A low sample count is a meaningful state, not a network error.

**Aggregation rule:** combine authorized reports into one robot-match observation using the definition's explicit report-reconciliation policy, then aggregate those robot-match observations. Ten reports for one match must not give that match ten times the weight of a match with one report. Preserve individual reports for drill-downs and audit. Report exclusions and user flag policy are explicit; a personal flag must not invisibly change everyone's shared aggregate.

**APIs:** `team.metrics` and `team.metric.detail`. Opening a card carries the selected metric, scope, and related tab variants. Do not prefetch every metric detail while rendering the grid.

## Numeric metric detail

Render the designed related metric control, team value, eligible-population comparison, difference, and per-match chart grouped by event. “All teams” means the eligible teams in the stated comparison scope, not all teams in the database. The comparison must give each eligible team equal weight unless the definition explicitly names another policy. The API supplies numerator/count information and a `comparisonDefinition` so the label can be explained.

For the Scoring example, Total/Auto/Teleop are related metric IDs, not arbitrary client-side recalculations. Compute the difference from the exact underlying values, then round the result according to its descriptor. The chart uses chronological match order within each event, with a text/table equivalent for accessibility. Missing observations leave gaps; zero-valued observations remain points. Selecting a point opens the matching report set or Match Detail through the established navigation, preserving the source filter.

Large histories paginate observations and load visible sections. Chart layout, downsampling if required, and formatted tick generation run outside the critical UI interaction path. A displayed downsample must preserve extrema and expose exact values on selection; it cannot change the aggregate summary.

**API:** `team.metric.detail`. The response includes descriptor, aggregate, comparison, data-point list, next cursor, and revision. Numeric custom-form questions reuse this renderer through the Forms adapter, not a second custom-question page.

## Data: Breakdowns and categorical detail

The Breakdowns tab displays the designed ordered categorical summaries. Each breakdown declares `single_select`, `multi_select`, or another explicitly supported denominator policy. Single-choice answer shares total 100% before display rounding when all answered categories are included. Multi-select shares are independent: each option count divided by answered submissions/observations; totals may exceed 100%. “Unknown,” missing answer, and “not attempted” are different concepts.

The role detail frame shows option chips followed by observations grouped by event, each with match and scouter attribution. Selecting an option filters the observations through that same breakdown definition. Multiple selected chips use OR semantics within one categorical field; filter combinations and their state are visible. Preserve raw option IDs even when display labels change between form versions. Each row opens its original report or form response according to its provenance.

**APIs:** `team.breakdowns` and `team.breakdown.detail`, with optional repeated `optionIds`. Do not send a per-card count request. The summary response contains the visible categories and counts, while detail loads the underlying paginated observations.

## Data: Notes

Render notes grouped by event as designed, with author/scouter attribution, match label, source workspace display identity, and an indicator when a correction exists. A shared-source scouter may have a permitted display name without exposing their account identity or email. Do not substitute the currently logged-in user's name for imported or anonymized authors.

Selecting a note opens the original raw report, or the Forms response when the note originated in a form. Preserve every report's provenance; identical text from two independently submitted reports is not automatically a duplicate. Empty notes are omitted, while whitespace-only validation happens when content is written. Keep text selectable and accessible, and do not render note text as executable HTML.

Corrections, if entered through an existing supported editor, use the report's explicit `canEditNotes` capability. By default only an admin in the owning workspace may correct that report. The original submission and revision history remain retained. This page does not introduce a new note-composer design.

**API:** `team.notes`; conditional report mutation uses `reports.notes.update`. Note contents and scouter identities must never appear in PostHog properties, logs, crash breadcrumbs, or traces.

## Data: custom forms, one or multiple responses

The source selector can show an authorized form such as the designed pit-scouting example. The source's visible response count controls the presentation, not a claim that all submitted responses are visible to the current user.

| Question kind | One response | Multiple responses | Reused drill-down |
| --- | --- | --- | --- |
| Number or rating | Exact answer with units/scale | Mean plus answered count and missing count; declared aggregation only | Numeric metric detail presentation |
| Single choice or boolean | Selected answer | Count and share per option | Categorical detail presentation |
| Multiple choice | Selected option chips | Independent count/share per option | Categorical detail presentation |
| Text | Original text with provenance | Separate attributed notes; no automatic prose merge | Notes presentation |
| Image | Image from media service | Ordered accessible image set with response provenance | Shared image viewer |

Do not average different rating scales or merge different question meanings solely because labels match. Group by stable question ID and compatible published schema version. The Forms adapter supplies the same numeric/categorical presentation types where compatible; it does not turn answers into fabricated Lovat scouting events. A tap on an underlying form observation opens its original Forms response.

**APIs:** `team.forms` provides visible source summaries and the selected form projection; the canonical Forms API owns schemas, response retrieval, media authorization, and answer drill-down contracts. See [Team API](../api/team.md#teamforms). This document deliberately adds no parallel custom-question-analysis resource family.

## Matches tab

Render shared match cards with Quals/Elims filters, focused team underline, actual result or explicitly predicted score, team identities, and accessible coverage state. Preserve event grouping if the scope spans multiple events. Do not show event-wide lunch/session breaks between a team's matches.

Tap a match to open Match Detail with the focused team's alliance selected. If alliance membership is unknown, use the deterministic default and announce that the team assignment is unavailable. Back restores the selected competition level and position. A completed match without reports still appears, and future scheduled matches do not acquire fake report counts or notes from previous matches.

The `Add tag…` text in the frame is not enough to establish a new persistent tagging feature. Use only the approved filter controls and a shared filter-chip implementation; additional tag creation requires its own agreed design and contract.

**API:** `team.matches`. Its card schema is the same as `events.matches` and never recalculates scores independently on this tab.

## Local data, reusable implementation, and motion

Split the feature into route/container, query/repository, domain selectors, and presentation components. `TeamIdentityHeader`, `MetricCard`, `MetricGrid`, `MetricComparison`, `MatchSeriesChart`, `BreakdownSummary`, `ObservationList`, `NoteCard`, and `SourceSelector` are reusable Magnolia compositions. Numeric/form/categorical adapters convert server and local projections into typed view models; they must not duplicate authorization or metric mathematics inside widgets.

Offline behavior is projection-based: cached observations, descriptions, and media continue to render. A missing detail cache shows a local-unavailable state while retaining the surrounding team identity. Flag/favorite commands can be durably queued using the sync contract and visible pending status. A note correction uses an existing revision and preserves a local draft during conflicts; it must never silently overwrite a newer correction. A revoked source must be removed from subsequent local views according to the session/source-visibility rules, including derived aggregates.

Follow [Magnolia](../design/magnolia.md), [motion](../design/motion-and-feedback.md), and [accessibility](../design/accessibility.md). Animate tab indicators and disclosure expansion using shared tokens. Avoid replaying number-count animations on every refresh, bouncing dense statistic cards, or drawing an entire chart every time the tab is restored. Selection feedback is immediate; data recomputation happens independently. Reduced motion uses direct state changes and opacity where appropriate.

## Analytics and acceptance

PostHog events: `team_viewed`, `team_tab_changed`, `team_source_changed`, `team_metric_opened`, `team_breakdown_opened`, `team_observation_opened`, `team_match_opened`, and `team_favorite_changed`. Capture renderer kind, navigation source, availability, offline/cache state, and latency buckets. Metric IDs must come from an approved non-sensitive registry; do not send custom question labels, answers, note text, search terms, or source memberships. A queued mutation and confirmed server mutation are distinct lifecycle events, not two successful user actions.

| Acceptance ID | Required evidence |
| --- | --- |
| `TEAM-01` | Identity, season, event, source, build, main tab, detail selection, and scroll survive the full team → match → report → back flow. |
| `TEAM-02` | Raw/adjusted/provider values expose correct definitions and provenance; unsupported seasons and partial provider data do not fabricate zeros. |
| `TEAM-03` | Unequal report counts per match do not overweight event metrics; excluded and missing samples are accounted for. |
| `TEAM-04` | Numeric comparison, rank ties, graph points, and summary use one scope and revision; rounding tests cover the inconsistent Figma sample. |
| `TEAM-05` | Single-select, multi-select, missing, and not-attempted cases have correct denominators and accessible labels. |
| `TEAM-06` | Forms with incompatible versions/scales do not merge; numeric/category/text/media drill-downs reuse existing presentations and open original responses. |
| `TEAM-07` | Notes retain permitted author/source attribution; unauthorized source data cannot leak through text, counts, chart points, or cached aggregates. |
| `TEAM-08` | Every designed empty state, partial state, offline cache state, long name, large text, chart keyboard/reader access, and reduced-motion case has coverage. |
| `TEAM-09` | History is generated asynchronously from cited sources, cached, dated, and unavailable rather than fabricated when grounding fails. |
| `TEAM-10` | Favorite/flag retry and stale note correction preserve intent without duplicate effects or silent conflict resolution. |

The existing legacy team routes are in [teamLookup.routes.ts](../../../apps/server/src/routes/analysis/teamLookup.routes.ts). They are migration evidence; the new typed resource contracts in this specification replace their unconstrained response shapes without changing Collection in this phase.
