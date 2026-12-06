# Match detail and raw reports

Status: proposed mobile implementation for the existing pre-match, post-match, expanded reports, raw report, and generic error designs. These are inspection and analysis surfaces. They do not introduce Collection capture, report-event editing, a new match predictor page, or a bracket editor.

## Design evidence

| Surface | Current Figma frames |
| --- | --- |
| Post-match, blue/red selection | [5494:8284](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5494-8284), [5494:8396](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5494-8396) |
| Expanded individual reports | [5839:12422](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5839-12422) |
| Pre-match, blue/red selection | [5835:5370](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5835-5370), [5835:5480](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5835-5480) |
| Raw report Overview | [5837:6770](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5837-6770) |
| Raw report Timeline | [5837:6860](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5837-6860) |
| Generic error with trace ID | [5837:6535](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5837-6535) |
| Shared compact match-card reference | [5494:9164](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5494-9164) |

The post-match red and blue sample frames contain inconsistent header scores. Implementation must show one canonical red/blue result regardless of the selected tab. The timeline includes placeholder sea-life text and durations; these are not event definitions or valid match timing requirements. All labels and timings come from validated season descriptors and stored report events.

## Match Detail: shared shell and navigation

**Route:** `/dashboard/matches/:matchId`, with optional `focusTeamId` and selected alliance in navigation state. A match is identified by its opaque canonical ID, not a match number alone. Event, competition level, set number, and match number determine its display label; qualification 3 at two events must never collide.

Enter from Home, Schedule, Team Matches, or another designed match card. If the entry includes a participating team, initially select its alliance; otherwise use the last selection for that match or a deterministic default. The header always uses fixed red-then-blue score order. Switching alliance changes the three robot rows, report list, and selected-alliance notes, while keeping the result header consistent.

The shell shows the event/match title, score or prediction, and Red/Blue segmented control. Separate official result, predicted result, and report availability in the model. A match can be officially completed without any reports, or have reports while official results remain unavailable. Coverage and official result state must not be collapsed into a single `complete` boolean.

Load the local match projection first and revalidate in the background. Preserve selected alliance, expanded participants, rank scenario, and scroll during refresh. When an official result arrives while the user views predictions, update the score header and content atomically, announce that a result is available, and avoid an automatic scroll jump. Stale predictions must not overwrite a later official result.

## Pre-match

The designed pre-match view contains predicted alliance scores, win probabilities, per-robot predicted contribution, and predicted ranking change with Win/Tie/Loss scenarios.

1. Display the “Predicted” label wherever a forecast could be mistaken for an actual result. Forecasts include model/version, computation time, input revision, and availability. A historical average may be an input but is not automatically a validated prediction.
2. Present red/blue outcome probabilities from the model. If the model includes draws, do not silently force red and blue probabilities to sum to 100% by dropping the draw probability. The display contract must explain the denominator; unsupported probabilities remain unavailable.
3. Render the selected alliance's participant predictions using season metric descriptors. “Predicted Fuel” in the sample is not a permanent cross-season field. Missing robot predictions are unavailable, not zero.
4. The Win/Tie/Loss control selects a precomputed scenario for the selected alliance. Each scenario uses the same ranking snapshot and documented bonus-RP assumptions. It changes the ranking-change rows, not the official standings or an actual result. Scenario estimates can be unavailable if there is no supported season ranking model.

Prediction computation runs in a worker or existing projection job, not in the interactive request path. The first release can expose an unavailable prediction state until the approved model is validated. It must not invent win probabilities to fill the Figma layout. Playoff matches omit qualification ranking-change scenarios and RP unless a specific supported event format genuinely defines them.

**API:** `matches.detail`; scenarios and both alliances belong to the same projection, so toggles need no network round trip. No new `/predictor` endpoint or page is required for this design.

## Post-match and expanded report rows

The post-match view separates official alliance totals from scouted robot metrics. The three participant rows show each robot's derived contribution and visible report count, with authorized source attribution. Do not add the three robot values and label the sum the official alliance score unless the metric's definition actually guarantees that relationship. Fouls and climb summaries identify whether they originate in official alliance scoring or reconciled observations; an alliance-level value must not be assigned to one robot without evidence.

Tapping a participant's report disclosure expands individual report rows as designed. Preserve each report, its author/scouter display identity, owning source workspace, submitted/observed time, reliability state where applicable, and its metric value. Two sources reporting on the same robot are separate observations; displaying only the most recent report would hide useful disagreement. Expansion loads the first page for that participant and retains the cursor for further rows. The main metric uses the declared reconciliation policy, while the expanded rows show original report-specific values.

Tapping an individual row opens Raw Report. Tapping a team identity opens Team Lookup with the current event and source scope. Distinct hit targets and accessibility labels prevent a disclosure tap from accidentally opening the team. A notes row opens its originating report and preserves the selected alliance when the user returns.

Notes retain source and author attribution, are rendered as plain content, and never enter analytics. If a visible note is corrected, the latest correction is displayed with provenance while the original remains auditable. External shared reports are not editable merely because their data is visible.

**APIs:** `matches.detail` for the initial view; `matches.reports` for expanded report rows, with participant and source filters. Raw report content is fetched only after selection or bounded intentional prefetch.

## Raw Report Overview

**Route:** `/dashboard/reports/:reportId`, default tab Overview. The header identifies the observed robot, match, and scouter as in the design, with a subtitle/accessible description carrying event and source context when needed to avoid ambiguity. It must not derive identity from the current team page after opening a different report.

Render the designed grouped values: report score and roles, scoring/feeding metrics, defense metrics, ratings, and climb results, using the applicable season registry. Each group is optional when unsupported; an old report is rendered by its recorded season/schema version. A rating such as `2/5` retains its original scale. “N/A,” “not attempted,” missing, and a measured zero remain distinct. Source report values are not silently replaced by the event-average metric.

The raw report is read only except for explicitly permitted user annotations or note corrections exposed through existing supported controls. The flag action is **the current user's annotation on a visible report**. It does not mutate the report owner's global reliability state. A global reliability status, if supplied, remains separate from `isFlaggedByMe`. This distinction is required by the existing user/report flag relation in [the Prisma schema](../../../packages/db/prisma/schema.prisma).

`canFlag` derives from visibility and `reports:flag`. `canEditNotes` derives from `reports:manage` plus ownership and role; the default is an admin in the owning workspace. The server checks those permissions on each mutation even if the client already hid the control. Members read report content and may manage only their own private flag; all shared corrections remain admin-only. A private flag must not affect shared reliability through the legacy threshold side effect. The original report submission remains immutable; authorized note corrections are revisioned annotations.

**APIs:** `reports.detail`, `reports.flag.set`, and `reports.notes.update` when an existing note editor is available. This specification does not add a new notes-editor page.

## Raw Report Timeline

The Timeline tab shows the original event sequence with elapsed time from the stored match-start reference and a descriptor-derived event label. Preserve stable event IDs and original sequence numbers. For equal timestamps, sequence number determines order. Record clock anomalies rather than reordering events into a plausible story or clamping them into guessed game phases.

Season phase boundaries and field labels come from the report's versioned season configuration. Unknown historical event types render a neutral fallback label and preserved time; the UI must not crash or expose an unvalidated raw payload. A missing start reference produces an explicit timing-unavailable treatment. It does not convert absolute submission timestamps into elapsed match time.

Timeline rows and Overview metrics use the same report revision. If the current revision changes while fetching the timeline, refetch or show a consistent prior snapshot, rather than pairing new notes/metrics with events from an unrelated revision. Switching tabs retains the scroll position of each tab. The shared flag state remains consistent in both views.

**API:** `reports.timeline`, ordered by original event sequence and cursor-paginated for unusually large reports. Notes corrections invalidate note-dependent views but do not rewrite captured event sequences.

## Loading, offline, conflicts, and errors

Cached match/report content is readable offline, with freshness information. A not-yet-cached report uses the shared unavailable state and preserves a route back to the match. Background revalidation failure does not replace valid content with a full error page. The generic Error design is for a blocking failure without usable content; show a safe message, retry/back, and a copyable request/trace identifier from the response. Never show stack traces or token contents.

Queue a desired-state flag command with its idempotency key and base flag revision; indicate pending and roll back only that optimistic annotation if rejected. A stale cross-device flag update requires reconciliation against the current state, not an endless retry. An authorized note correction requires its note revision and retains the local draft after `412`. It must be possible to compare the returned current text and deliberately retry; no automatic last-write-wins merge of prose. Revoked access prevents queued commands from applying and removes sensitive cached projections according to the shared offline policy.

## Reuse, effects, analytics, and acceptance

Use shared `MatchHeader`, `AllianceSelector`, `MetricRow`, `ReportDisclosure`, `SourceAttribution`, `NoteCard`, `TimelineRow`, `CapabilityAction`, and `ProblemState` compositions. Score formatting and RP rules come from the same domain adapter used by MatchCard. API clients, adapters, and presentation must be separable so tablet/desktop layouts can later rearrange the same sections without changing resource contracts.

Follow [motion and feedback](../design/motion-and-feedback.md): alliance indicator transition, short disclosure expansion, pressed-state feedback, optional light native selection haptic, and a static selected flag with a brief confirmation. Do not flash the whole match on refresh or animate a predicted score into an official score as though it were counting actual points. Reduced motion preserves selection and loading feedback without translation or chart-drawing effects.

PostHog events: `match_viewed`, `match_alliance_changed`, `match_prediction_scenario_changed`, `match_reports_expanded`, `report_viewed`, `report_tab_changed`, `report_flag_changed`, and `report_note_correction_submitted`. Record status, selected renderer/scenario, cache state, and timings; exclude scores tied to private strategy, note text, report IDs, scouter names, and source-workspace membership by default. Use the shared analytics allowlist for any identifiers later approved. Failed mutations are measured separately from confirmed success.

| Acceptance ID | Required evidence |
| --- | --- |
| `MATCH-01` | Red/blue selection never changes the canonical official result; score/card/detail fixtures agree. |
| `MATCH-02` | Actual results, predicted values, win probabilities, missing data, and qualification-only RP/rank scenarios remain distinguishable. |
| `MATCH-03` | Predictions carry versions/assumptions; unsupported models return unavailable states rather than fabricated forecasts. |
| `MATCH-04` | Expanded reports preserve independent sources and authors, paginate stably, and never reveal unauthorized source counts. |
| `MATCH-05` | Match → team/report → back preserves alliance, scope, expansion, and position; an incoming official result updates atomically. |
| `REPORT-01` | Historical metric schemas, ratings, missing values, and distinct unknown/not-attempted/zero states render correctly. |
| `REPORT-02` | Timeline preserves duplicate timestamps, sequence, unknown events, anomalous clocks, and missing start references. |
| `REPORT-03` | Own flags and global reliability remain distinct; member/admin ownership permissions are enforced server-side and in offline replay. |
| `REPORT-04` | Retried commands do not duplicate effects; stale note revisions preserve drafts; shared-source report corrections are denied. |
| `REPORT-05` | Error copy includes a safe correlation ID; offline cache, large text, screen reader, reduced motion, and navigation restoration pass. |

Endpoint schemas, examples, permissions, preconditions, and invalidation rules: [Matches and Reports API](../api/matches-and-reports.md). Legacy inspection endpoints are documented by [scoutreport.routes.ts](../../../apps/server/src/routes/analysis/scoutreport.routes.ts); this phase does not change Collection's capture protocol.
