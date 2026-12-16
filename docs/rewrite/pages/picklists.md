# Picklists

**Design evidence:** `5842:27276`, `5842:27327`, `5842:27450`, `5851:12500`, `5849:5961`, `5849:5777`, `5849:4978`, `5849:5602`. **Requirements:** PICK-001–014. **Contract:** [Picklists API](../api/picklists.md). Routes live under `/dashboard/picklists` with stable resource IDs; settings is a menu/overlay, not a second resource.

## Library

The Picklists dock opens a searchable library. Rows show name, creator display label and relative last-edited time; tapping opens the resource. Search matches normalized name, not private scoring notes. For admins, the plus action opens the designed Create Picklist form and the empty state uses the existing invitation to create. Members see shared picklists with no create action; their empty state says that no picklists have been shared with the team yet. A search with no matches uses a filtered-empty message rather than claiming no picklists exist.

`picklists.list` returns only resources the caller may see, with edit/share/delete capabilities. Admins see all active-workspace private and shared resources in the same designed list, including resources created by another admin; members see only workspace-shared resources. Metadata communicates creator and visibility without inventing new tabs. A creator-private label means hidden from members, not hidden from workspace admins. Sort by last edited descending with stable ID tiebreaker. Store user search/scroll while navigating into a list. Deletion removes the row only after acknowledgement; offline snapshots distinguish stale items from missing access.

**Acceptance:** PICK-001 verifies member read-only access to shared lists, admin access to another creator's private list, private/cross-workspace isolation, search/cursor behavior and empty versus filtered empty. PICK-002 verifies creation returns to the new list and a retry cannot create a duplicate.

## Create and edit weights

Only admins enter Create/Edit. The current design has a name field, a vertical slider list and a sticky Create Picklist action. Use the same composition for Edit picklist with existing values and Save changes. Metric labels/units come from a fixed season metric catalog; the frame's Total Points, Auto Points, Teleop Points, Driver Ability, Defends, Endgame Result, Defense Effectiveness, Feeds, Total Throughput and defense-time rows are season examples, not a universal unversioned enum.

**Proposed detail:** weights range from 0 to 6 in 0.5 increments, default 1 for a configured starting subset and 0 for others. The 3x midpoint in Figma is illustrative. Expose each slider's current numeric value and an accessible increment/decrement or numeric-entry alternative. At least one metric must have positive weight. A weight is a preference multiplier, not multiplication of incompatible raw units.

The picklist captures event, season, participant cohort and source scope from the current context at creation. Show that scope as a compact summary in the existing form/header. This necessary context is not a new picker page. Draft 1 keeps a saved picklist's scope immutable because the current editor designs only name and weights; creating another picklist from a different current context selects another scope. Saved `teamSourceRule` and `tournamentSourceRule` include/exclude preferences resolve to explicit authorized source/event arrays when capturing this scope; an empty selection cannot silently become all sources. Global Settings changes do not alter an already saved list silently. Any robot-build selection is resolved per team, never one build ID applied to the whole cohort.

Keep edits as a local draft. Validate name (1–80 characters after trimming), known metric IDs, finite half-step weights, nonzero total weight and permitted scope before submission. When offline, Create/Save confirms local pending state; it does not claim a teammate can see the result. Fresh data can update a preview, but the saved resource records its input revision and algorithm version.

**API:** `picklists.catalog`, `picklists.create`, `picklists.update`, optionally `picklists.preview` after debouncing explicit changes. **Acceptance:** PICK-003 covers keyboard slider precision and all-zero validation; PICK-004 covers incomplete metric availability and stable scope.

## Scoring semantics

The frame shows weighted scores and contributions but does not establish an algorithm. The following is a **proposed default** that must be reviewed before production scoring, with its version persisted:

1. Compute each team's eligible raw metric value for the captured scope using the fixed metric definition and minimum sample requirement.
2. Normalize each positive-weight metric to a percentile within the eligible event cohort, using a tie-aware midrank. Higher-is-better maps upward; lower-is-better is inverted. A cohort containing one eligible value or all equal values gives 0.5 to those values.
3. Compute contribution `100 × weight × normalizedValue / sum(weights)`. The score is the sum of contributions, in the range 0–100. Round for display only; sort full-precision values.
4. If a positive-weight metric is unavailable for a team, show an incomplete score and place that team in a clearly labeled unscored section after scored teams. Do not silently treat missing data as zero or renormalize away a weakness. An admin can set that metric's weight to zero for the entire list; members only inspect the saved scoring definition.
5. Ties sort by competition team number, then stable ID. A rank is a displayed position, with equal-score explanation; do not randomly move ties between refreshes.

For `n > 1`, `p = (r - 1)/(n - 1)` where `r` is the average one-based ascending rank. Thus two equal low values in a three-value cohort receive `p=0.25`, and the highest receives `p=1`. A metric's categorical mapping must be explicitly defined and ordered in the season catalog; never average arbitrary option indices. All constants, denominator rules and missing-data policies belong in shared domain code and fixtures.

**Acceptance:** PICK-005–006 cover units, direction, ties, singletons, null versus zero, missing inputs, stale input revision and identical client/server results. The Figma examples `98` and `15.32` are sample data and do not override the chosen algorithm.

## Weighted table and team contribution

Weighted mode shows Rank, Team and Score. Row tap enters the designed per-team contribution view. Stable row identity preserves scroll while data revalidates. Team number/name and score remain visible at small widths; long nicknames truncate accessibly. The list shows whether its scores are current, stale or incomplete without an intrusive new dashboard.

The contribution view shows team identity, relevant event rank/record, weighted score and one row per positive-weight metric with raw value/unit, cohort rank, multiplier and contribution. The contribution sum must match the unrounded score. A team rank such as `#5` is explicitly official event rank or picklist position; do not reuse an unlabeled badge for both. View in Team Lookup and View matches pass the picklist's captured team/event/source context.

**API:** `picklists.get`, `picklists.ranking`, `picklists.team`, reused Team/Match APIs after navigation. Ranking rows and contribution views carry one ranking snapshot ID binding weights, inputs, cohort and algorithm. Cached ranking rows permit offline viewing for members and offline ordering for admins; a contribution view requires its separately cached detail or complete local inputs. **Acceptance:** PICK-007 verifies explanation math and matching scope; PICK-008 verifies return navigation and no source widening.

## Unlock, manual ordering and reset

For admins, Settings → Unlock Picklist opens the designed confirmation. Members read the same saved manual order without drag handles, Reset, cohort-acceptance, or unlock controls; a roster mismatch may display pending reconciliation without submitting it. Unlock changes mode from weighted to manual and snapshots the current ordering. It preserves weights, scoring algorithm and per-team explanations. The design's “remove the weighted sort” means sorting is no longer automatic; it does not mean delete the user's metric configuration.

Manual mode shows drag handles and the Reset to weighted mode action. Drag performs local reorder with stable IDs, edge autoscroll and an accessible move up/down alternative. Persist one order update after the gesture finishes, not every pointer event. Keep score as informational. A new data revision may change displayed scores but must not reorder manual teams. If the event roster changes, show a pending reconciliation preview: append new teams in team-number order and mark removed entries unavailable. An explicit confirmation uses the existing reorder action to accept the current cohort/order atomically; it does not silently change saved scope or order.

Reset opens the shared confirmation pattern, explains that the manual order will be replaced, then recomputes from preserved weights and current authorized inputs. Require `If-Match`; concurrent reorder is not silently discarded. A retained local draft can be recovered after conflict. No real-time collaborative cursor or CRDT is required for this phase.

**API:** `picklists.setMode`, `picklists.reorder`, `picklists.get`. **Acceptance:** PICK-009–010 cover exact permutation validation, concurrent edits, interrupted drag, offline durable order and reset cancellation.

## Settings actions

| Action | Flow and meaning | API |
| --- | --- | --- |
| Share to team | Confirm workspace visibility; all underlying sources must be authorized under that workspace's sharing policy. No public link or external send is implied. | `picklists.share` |
| Edit picklist | Reuse weight editor with saved scope and values; preserve mode unless explicitly changed. | `picklists.get/update` |
| Unlock | Confirm transition to manual, retain weights and score metadata. | `picklists.setMode` |
| Duplicate | Create caller-owned private copy of definition, scope, mode and order; new identity, fresh computation and no copied history. | `picklists.duplicate` |
| Export as CSV | Export this list's recorded revision, order, scores, missing flags and contribution columns; use shared export job flow. | `picklists.export`, `exports.get/download` |
| Delete | Confirm named resource; irreversible resource deletion and cache invalidation after server success. | `picklists.delete` |

All actions in this table are admin-only except **Export as CSV**, which members may use for a list and snapshot they can already read. Members can open rankings, inspect contributions, follow Team Lookup/Match links, and export that authorized snapshot; they cannot create, edit, unlock, reorder, reset, share, duplicate, or delete. Hide the corresponding controls and guard management-only deep links. A read-only list must not start a weight draft, autosave, or a background create/reconcile command.

Admins can manage every server-persisted list in the active workspace, including creator-private lists. `ownerUserId` records attribution and does not retain edit rights after the owner becomes a member. Admins remain subject to workspace ownership and source entitlements; they cannot obtain another workspace's data by changing visibility. Explain private visibility as “Only admins” in supporting copy using the existing menu/header pattern, without adding a new visibility picker. Scope revocation can make a shared list unavailable; do not expose previously computed private values after access is lost.

**Acceptance:** PICK-011–014 cover admin sharing/duplication/deletion, member denial for every management action including duplicate and candidate preview, member export limited to the visible snapshot, export revision/grain, and destructive action/concurrency. Test a formerly owning admin demoted to member, both while editing and before queued replay. A member browsing a list, weights, contribution, or manual order sends reads only, apart from an explicit permitted export job.

## States, implementation and feedback

Handle library loading/empty/error, unavailable resource, no eligible event teams, insufficient data, computation pending, stale score snapshot, offline draft, failed save and conflict. Keep an existing list usable while recomputing, clearly marked with its old input revision/time; do not replace scores with zeros. Background recomputation follows the worker/read-model boundary. When current authorization reports an admin-to-member change, stop local editor subscriptions/autosave, remove management affordances, and block pending writes. A read lease never preserves write permission. Keep blocked drafts only while their underlying content remains readable; private-list access loss purges those snapshots/drafts. Later promotion requires an explicit review before re-submission. Device-only drafts are not automatically shared with other admins.

Use a `PicklistRepository`, pure scoring domain module, feature store for current draft/mode and shared TeamRow/Metric/SaveStatus components. Score presentation and persisted manual order must be separate arrays. Motion uses MOT-004–007, MOT-010–012, MOT-014 and MOT-017. Emit `picklist_created`, `picklist_weights_saved`, `picklist_mode_changed`, `picklist_reordered`, `picklist_shared`, `picklist_duplicated`, `picklist_export_requested`, `picklist_deleted` and `picklist_team_viewed`; send enum/count/revision metadata, not ranked team lists or private score payloads.
