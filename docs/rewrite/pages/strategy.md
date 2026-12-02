# Strategy and whiteboards

**Design evidence:** Strategy Home `5856:4927`, match Overview `5856:5203`, Whiteboards `5857:24178`, Notes `5857:26924`, editor `5857:24455`. **Requirements:** STR-001–014. **Contract:** [Strategy API](../api/strategy.md). Canonical client routes use `/dashboard/strategy` and `/dashboard/strategy/plans/:planId`.

## Strategy Home

The current event and own competition team determine the next match card. Its `planId` from `strategy.home` opens an existing plan for admins and members. If no plan exists, an admin's explicit entry may create it using the idempotent match/workspace uniqueness rule; a member opens the already-designed Match Detail with read-only predictions and a compact “No strategy plan yet” notice. A member must never call create to discover a plan. Reading the Home payload itself must never create records. Match Plans shows the compact saved-match summary present in the frame. Individual chips may enter their existing plans; a full plan-browser destination is deferred.

Tools list retains designed labels. For admins, Quick Whiteboard resumes the caller's recent private board in the existing editor, or creates a standalone draft when none exists. Members have no Quick Whiteboard access: omit its launch action or use the existing unavailable-row treatment with an admin-only explanation, and never return private-board metadata. Predicted Qual Rankings, custom Match Predictor and custom Alliance Viewer are capability-gated because their destination pages lack current designs. Do not send users to legacy reference screens. No automatic strategic recommendation or model-generated instruction is part of this phase.

**API:** `strategy.home`, `strategy.createPlan`, `strategy.createQuickBoard`. **States:** no current event, no upcoming match, event schedule unavailable, no saved plans, offline cached schedule. **Acceptance:** STR-001 checks next-match identity and completed-match exclusion; STR-002 checks admin idempotent entry, member routing without plan creation, and disabled admin-only/undesigned tools.

## Match Overview

Header identifies event and match. The three partner chips are the selected alliance's participants, with team numbers and accessible full names. The Overview/Whiteboards/Notes tabs share one plan and selected alliance. Red/Blue selection updates participant context; it is not a toggle that swaps actual scores or changes the own-team identity.

The prediction strip shows two predicted alliance scores and win probabilities. Below it, the season's selected predicted metric appears per participant; the Fuel label in the reference is season-specific. Win/Tie/Loss selects the conditional ranking-change scenario for the viewed alliance. It does not modify a prediction or claim that a ranking change is guaranteed. Show model version/time, unavailable status and assumptions in compact explanatory UI using existing disclosure/tooltip patterns.

Use the same `MatchPrediction` projection as [Match detail](../api/matches-and-reports.md), including tie probability, input revision and nullable participant predictions. If tie probability exists, the two win percentages need not total 100%; explain the tie probability rather than renormalizing silently. Scenario rankings depend on every modeled match and RP assumption. Scores and probabilities come from a validated materialized model; absent model or inputs displays unavailable, never Figma sample numbers. Predictions do not update official results.

**API:** `strategy.getPlan`, reused `matches.detail` projection as needed. **Acceptance:** STR-003–005 verify alliance selection, matching model revision across pages, null versus zero, scenario assumptions and invalidation after corrected results.

## Phase whiteboard overview

Whiteboards shows a scrollable preview card for each season-defined phase. Current reference labels are Auto, Transition, Inactive, Active and Endgame. These are configuration for the referenced season, not universal rules for 2027 or later. Each card preserves the field aspect ratio and indicates saved/local-pending state. Tapping opens the same field screen with a specific board ID and phase: editing for admins and a read-only viewer for members. The member variant keeps field context, close, and navigation while removing drawing tools, draggable markers, eraser, Undo/Redo, and save controls. Do not load full editable geometry for all previews before the first screen is usable; request thumbnails or small board summaries.

Boards belong to the plan, workspace and phase; each board's version is independent. A quick board has no match/phase unless explicitly associated later in a designed flow. Draft 1 does not add that association flow. Preview thumbnails are derived artifacts, not the source of truth.

**API:** `strategy.boards`, `strategy.getBoard`, `strategy.saveBoard`, authorized media preview. **Acceptance:** STR-006 verifies phase identities/order, missing preview fallback and persistence across tab navigation.

## Whiteboard editor

For admins, the designed editor contains the field, robot markers, color tools, eraser, close, Undo and Redo. Members use the same renderer with pointer mutation handlers and autosave subscriptions unmounted; viewing a board does not allocate an editable draft, dirty revision, or local undo history. Their field can remain navigable without exposing drawing gestures. **Necessary implementation detail:** add a compact contextual title/phase and save-state label within the existing editor; otherwise the user cannot tell which phase is being edited or whether it survived closing. Do not invent a separate editor page variant.

Use a versioned field asset and normalized `[0,1]` coordinates with a fixed canonical orientation. The display may rotate/mirror for the selected alliance, but serialize canonical coordinates. Letterboxing and viewport resizing must not stretch strokes or move robot positions relative to field features. Store vector stroke points, tool, semantic color, width and ordered object IDs. Robot markers use team identity and position/rotation; they are not baked into a screenshot.

Pointer capture gives smooth drawing; process coalesced pointer samples when supported and simplify redundant points without changing the path beyond a bounded tolerance. Treat touch drawing and scrolling deliberately: while drawing inside the field, prevent page scroll; outside the field, ordinary navigation remains usable. Multi-touch gestures must not accidentally become long scribbles. Pen/pointer tool support is optional until device-tested.

Undo/redo is local command history with grouped strokes and robot moves, not an HTTP call per point. Undoing after a save creates a new edited board state; it does not delete a server audit revision. After each completed stroke/object gesture, commit a local transaction. Debounce server autosave one second after the last edit, never sending more than once per second, and flush the local draft before close/background. A network flush cannot be guaranteed during OS termination; durable local state is the guarantee.

Use whole-board optimistic concurrency in draft 1. A conflicting remote save preserves both the local draft and latest server version, offering load-latest/keep-draft through the shared conflict pattern. Never merge overlapping vector operations by timestamp or silently overwrite another strategy editor. There are no live cursors or continuous collaborative streaming requirements.

**API:** `strategy.getBoard/saveBoard`; current ETag is board-specific. **States:** loading field asset, offline draft, storage full, conflict, invalid/oversized board, missing season asset, access revoked. **Acceptance:** STR-007–010 cover coordinate roundtrip, rotation, erase/undo/redo, interrupted autosave, local crash durability, conflict and accessibility alternatives. The default board payload ceiling is 1 MiB; report the limit before losing a local drawing.

## Partner notes

Notes displays one section for each partner on the selected alliance, in stable participant order. Admins receive the designed editable fields; members receive selectable read-only text and the same empty-note placeholder, with no keyboard-triggering inputs, Save action, dirty state, or autosave. The sample Auto/Inactive text is example content, not generated advice. Each note is plain text, proposed maximum 4,000 characters; admin edits use local persistence and debounced save. Separate note resources allow two editors to update different partners without conflicting with the whole plan. The same note still requires a base ETag.

Keep the last focused text field visible above the keyboard. Back preserves a durable draft; a failed server save shows pending/error state. Source/team notes from Team Lookup remain distinct from this private match plan and must not be silently copied into a shared plan. New alliance-wide notes, comments, attachments or AI authoring controls require designs and are deferred.

**API:** `strategy.notes`, `strategy.getNote`, `strategy.saveNote`. **Acceptance:** STR-011–012 check per-partner identity, two-user edit conflicts, Unicode/length, keyboard layout and absence of note content from telemetry.

## Permissions, lifecycle and modularity

Plans and boards are workspace strategy data. Admins have full workspace management access and `strategy:write`; members have `strategy:read` for plans, plan boards, and partner notes, with no create/edit/draw/note/acknowledgement rights. A member's previous creator identity never overrides the current role. Capabilities control the rendered affordances and route guards, while the API checks them independently on every request. An admin can manage another creator's server-persisted plan/board in the same workspace; role never grants access to a different workspace or unshared source data.

A plan is unique per workspace and match. A quick board is marked private, meaning unavailable to members and available to workspace admins, with no new sharing control. Creator labels preserve attribution. Device-only quick-board drafts remain on that device; they are not automatically visible to other admins. An admin may recover an authorized local draft offline. Delete/rename/share controls absent from current Strategy designs are not added as user-facing workflows.

On a confirmed admin-to-member change, stop note/board autosave, cancel future editing gestures, remove management tools, and block queued writes. The server rechecks current role even for retries carrying old capability snapshots or receipts. Keep local plan drafts only within their remaining read entitlement/lease and do not resubmit without explicit review if the user is later promoted again. Purge inaccessible private quick-board snapshots and drafts when access loss is reconciled. A read-only cache lease never grants write authorization.

Plan data is independent from predictions. Prediction recomputation updates read models without altering notes/drawings. Schedule corrections reconcile participant identities explicitly: retain notes with their original team IDs and mark a replaced participant's note detached rather than displaying it under the replacement. **Proposed detail:** the existing tab shows a compact reconciliation notice; an admin editing the revised plan must acknowledge the schedule change. Members see the notice and updated read-only content without an acknowledgement action or request.

**API:** `strategy.acknowledgeSchedule` records explicit acknowledgement in the existing notice; subsequent board/note writes atomically verify both the current schedule revision and that acknowledgement. **Acceptance:** STR-013 checks member read-only plans/boards/notes, denied member writes including direct calls and formerly owned resources, admin access to another creator's same-workspace quick board, private/cross-workspace isolation, demotion with pending autosave/offline commands, and no write on member page entry; STR-014 checks schedule changes and model/plan independence. Use feature repositories for plans, boards and notes; a shared field renderer is independent of season assets and storage. Use MOT-004, MOT-007, MOT-013, MOT-016–019. Emit `strategy_plan_opened`, `strategy_alliance_changed`, `strategy_scenario_selected`, `whiteboard_opened`, `whiteboard_saved`, `whiteboard_conflict`, `strategy_note_saved` with IDs/enums/counts approved by analytics policy; never transmit text, strokes, coordinates or full private plans.
