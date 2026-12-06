# Scouting management

**Current designs:** [Schedule](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5875-6243), [Scouters](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5880-6393), [Responses](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5880-6493). Review-ready D-24, D-25, D-27, D-28. D-26 scouter-detail and D-29 QR ingestion are not in scope. **Requirements:** SCOUT-001–012. **API:** [Scouting](../api/scouting.md).

## Root, scope and permissions

Route /dashboard/scouting with Schedule (default), Scouters and Responses tabs. Use the current-event context from Preferences; retain active tab, filters, scroll and return context across dock switches. Match scouting is the existing Lovat report stream, not a Custom Form definition or a new Collection flow. All three tabs are workspace-operational views: the caller's active workspace and chosen event determine the roster, assignments and received reports. Personal teamSourceRule/tournamentSourceRule apply to analytical projections, not management coverage: show the workspace's own event and label it “Your team's scouting”. Do not silently override or save the user's analytical preferences. External shared reports do not count as own scouter work. No training reports in competition coverage. Members may inspect authorized own-workspace schedule, roster summaries and reports; admins also manage shifts. No-team accounts cannot enter. No personal role switch, capture or QR import.

## 1. Schedule

Reuse the Forms team-match coverage grid, with one section per shift. Show real shift label or inclusive match range; do not copy repeated Q1 labels or invent Friday/Saturday labels where shift metadata is absent. The six ordered station columns map to R1/R2/R3 and B1/B2/B3 with accessible labels. Every cell displays assigned scouter count, distinct scouters who submitted valid reports and explicit coverage state. Show separate icons/accessible descriptions for unassigned, assigned/pending, partially covered, fully covered and missed; include unknown/voided match or schedule revision states without implying a missing report. Multiple distinct assigned scouters in a slot are valid. Multiple submissions from the same scouter count once for assignment completion and remain separate reports in Responses. An unassigned scout's valid report may cover a target but cannot retroactively complete someone else's assignment.

Info opens the reusable Forms coverage legend. Tapping a populated target opens a standard slot inspection/response list or existing match/raw report detail; preserve selected shift and station. Do not navigate to a new detail family. Any uncovered interval not assigned to a shift appears as an unassigned schedule group so gaps are visible. Incomplete match geometry displays unknown slots instead of fabricated team identities. Distinguish schedule unpublished, no assignments, no submissions, filtered empty and offline cache miss.

Manage assignments is a sticky primary action above the dock, visible only to Admin. Reuse Forms shift-manager, edit/delete and scouter selector compositions (5763:11608, 5763:11979, 5763:12472, 5758:10845). Do not create an actual Form to manage standard scouting. Use a common typed shift editor with separate resource adapters for Lovat match scouting and custom Forms, sharing validation, inclusive schedule range, multi-scouter slot arrays and stable IDs. Add/edit/delete/reassign in a local draft; explicit Save submits the whole plan atomically with current schedule revision and ETag. Reuse deterministic auto-assignment preview where supported by the shared manager, with no persistence until Save. Protect completed/locked historical assignments; future ranges may change. Overlapping ranges, duplicate simultaneous scouters, archived/ineligible IDs and obsolete schedule mappings produce field errors. A conflict keeps the draft and offers latest plan review. Save is online-only because current Collection clients read the shared legacy schedule; local draft survives process death but is never automatically replayed into a changed schedule. Members see coverage and may inspect shifts without editor or hidden write calls.

**API:** scouting.coverage, scouting.shifts.get, scouting.assignees, scouting.shifts.preview, scouting.shifts.replace. Revalidate coverage after acknowledged schedule save or new reports.

## 2. Scouters

Use the designed searchable list with each permitted scouter's display name, number of reports and missed assignments. This is a collection-side scouter identity, not necessarily a Dashboard account or membership. Retain stable UUID mappings and safe attribution; never show contact email, provider subject or team code. Count accepted nontraining original reports received for the selected own-workspace event. Missed counts are distinct assigned target/scouter edges for finalized matches beyond a documented grace period with no valid matching report; future/pending, canceled, unresolved, and still-in-grace matches never count as missed. Late valid submissions reconcile counts and coverage. Explicitly show unknown if finalization timestamps or assignment history cannot support the metric; do not infer misses from the number of matches with any report. Scouters without assignments may have reports and zero missed; roster includes eligible workspace scouters even with zero reports, with historical attribution retained for archived scouters who worked at this event.

Search names with debounced, cancellable requests; page the results; render counts as data, not sample fixtures. The chevron in the design is a future scouter-detail destination; until D-26 is designed, do not expose an active dead link. Proposed first-draft fallback: tapping a scouter filters the already-designed Responses tab by that scouter, with a visible removable chip and Back restoring the roster. No separate profile, archive/delete scouter, editing or creation screen is authorized.

**API:** scouting.scouters, scouting.responses (scouter filter). No scouter detail route in this phase.

## 3. Responses

Use the designed searchable list: team number and station, canonical match label, safe scouter display name and uploaded/received timestamp. Sort by receivedAt descending with report ID tie-breaker, not capturedAt or client clock. Relative time is derived client-side from absolute timestamp with accessible absolute value; unknown historical upload time is explicitly unavailable. Filter by query, match, team, scouter, station and own private flag through existing list/search/filter components. Do not create a second response detail renderer; tap opens Raw Report Overview/Timeline with return context. In a readable report, personal flag is the existing self-service flag, not global reliability mutation. Existing authorized correction only uses reports.notes.update; no new report mutation or ingestion route. Preserve all distinct accepted original reports; duplicate transport retries are not extra submissions. Responses count and row state reflect authoritative capture revisions and own source visibility. Search does not scan private note text or hidden records.

**API:** scouting.responses, reports.detail, reports.timeline, reports.flag.get/set, reports.notes.get/update where permitted. A missing/revoked raw report opens the shared denied/error state.

## Implementation, effects and acceptance

Use feature repository ScoutingRepository with shared CoverageGrid, ShiftEditor, ScouterPicker and ResponseList components. Share typed IDs, shift validation and schedule normalization with Forms in framework-independent domain code. Do not couple operational coverage to analysis source filters or to a dashboard membership ID. Cache/paginate independently by workspace/event, schedule, shift plan, report and roster revisions; cancel obsolete request generations. Reuse Magnolia segmented tabs, search, list transitions, sticky action, sheets, toast and progress, including reduced motion. No additional native capture permissions, QR scanning or Collection changes.

| Requirement | Acceptance |
| --- | --- |
| SCOUT-001 | Dock and tabs, event switching, back/return context and no-team/denied behavior. |
| SCOUT-002 | Six-slot grid, correct station/order/shift ranges, accessible legend, unassigned interval and unknown geometry. |
| SCOUT-003 | Distinct target versus scouter-edge completion; multiple reports/scouts, unassigned submission, training exclusion. |
| SCOUT-004 | Missed only finalized eligible assignments after approved grace; late arrivals reconcile; missing timestamp unavailable. |
| SCOUT-005 | Shared shift editor for standard and Custom Forms, independent persistence; duplicate/range and eligible-roster checks. |
| SCOUT-006 | ETag/schedule revision, atomic whole-plan save, protected history, concurrent writers and legacy read consistency. |
| SCOUT-007 | Member reads, no manage/preview/save; direct denied writes and demotion/retry; admin same workspace access. |
| SCOUT-008 | Scouter identity independent of account, archived historical attribution, bounded search, report counts. |
| SCOUT-009 | Responses stable ordering, filters and raw-report navigation; no separate scouter-detail screen. |
| SCOUT-010 | Own-workspace management scope stays independent of analytical source rules; foreign workspace inaccessible. |
| SCOUT-011 | Offline cache shows freshness, local draft persists, no background schedule writes; lost response safely reconciled. |
| SCOUT-012 | Screen-reader coverage labels, small phone scroll/keyboard, motion and telemetry redaction. |

Analytics: scouting_tab_viewed, scouting_filter_changed, scouting_report_opened (client); scouting_schedule_saved (server-confirmed). Allow only tab/filter-kind/availability/count/result, no report or scouter ID, name, search text or roster content. See [analytics](../quality/analytics.md).
