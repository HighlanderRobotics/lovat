# Strategy and whiteboards

**Design evidence:** Strategy Home `5856:4927`, match Overview `5856:5203`, Whiteboards `5857:24178`, Notes `5857:26924`, editor `5857:24455`. **Requirements:** STR-001–014. **Contract:** [Strategy API](../api/strategy.md). Canonical client routes use `/dashboard/strategy` and `/dashboard/strategy/plans/:planId`.

## Strategy Home

The current event and own competition team determine the next match card. It opens an existing plan or creates a draft plan on the user's explicit entry action, using an idempotent match/workspace uniqueness rule. Reading the Home payload itself must never create records. Match Plans shows the compact saved-match summary present in the frame. Individual chips may enter their existing plans; a full plan-browser destination is deferred.

Tools list retains designed labels. Quick Whiteboard resumes the caller's recent private board in the existing editor, or creates a standalone draft when none exists. Predicted Qual Rankings, custom Match Predictor and custom Alliance Viewer are capability-gated because their destination pages lack current designs. Do not send users to legacy reference screens. No automatic strategic recommendation or model-generated instruction is part of this phase.

**API:** `strategy.home`, `strategy.createPlan`, `strategy.createQuickBoard`. **States:** no current event, no upcoming match, event schedule unavailable, no saved plans, offline cached schedule. **Acceptance:** STR-001 checks next-match identity and completed-match exclusion; STR-002 checks idempotent entry and disabled undesigned tools.

## Match Overview

Header identifies event and match. The three partner chips are the selected alliance's participants, with team numbers and accessible full names. The Overview/Whiteboards/Notes tabs share one plan and selected alliance. Red/Blue selection updates participant context; it is not a toggle that swaps actual scores or changes the own-team identity.

The prediction strip shows two predicted alliance scores and win probabilities. Below it, the season's selected predicted metric appears per participant; the Fuel label in the reference is season-specific. Win/Tie/Loss selects the conditional ranking-change scenario for the viewed alliance. It does not modify a prediction or claim that a ranking change is guaranteed. Show model version/time, unavailable status and assumptions in compact explanatory UI using existing disclosure/tooltip patterns.

Use the same `MatchPrediction` projection as [Match detail](../api/matches-and-reports.md), including tie probability, input revision and nullable participant predictions. If tie probability exists, the two win percentages need not total 100%; explain the tie probability rather than renormalizing silently. Scenario rankings depend on every modeled match and RP assumption. Scores and probabilities come from a validated materialized model; absent model or inputs displays unavailable, never Figma sample numbers. Predictions do not update official results.

**API:** `strategy.getPlan`, reused `matches.detail` projection as needed. **Acceptance:** STR-003–005 verify alliance selection, matching model revision across pages, null versus zero, scenario assumptions and invalidation after corrected results.

## Phase whiteboard overview

Whiteboards shows a scrollable preview card for each season-defined phase. Current reference labels are Auto, Transition, Inactive, Active and Endgame. These are configuration for the referenced season, not universal rules for 2027 or later. Each card preserves the field aspect ratio and indicates saved/local-pending state. Tapping opens the same editor with a specific board ID and phase. Do not load full editable geometry for all previews before the first screen is usable; request thumbnails or small board summaries.

Boards belong to the plan, workspace and phase; each board's version is independent. A quick board has no match/phase unless explicitly associated later in a designed flow. Draft 1 does not add that association flow. Preview thumbnails are derived artifacts, not the source of truth.

**API:** `strategy.boards`, `strategy.getBoard`, `strategy.saveBoard`, authorized media preview. **Acceptance:** STR-006 verifies phase identities/order, missing preview fallback and persistence across tab navigation.

## Whiteboard editor

The designed editor contains the field, robot markers, color tools, eraser, close, Undo and Redo. **Necessary implementation detail:** add a compact contextual title/phase and save-state label within the existing editor; otherwise the user cannot tell which phase is being edited or whether it survived closing. Do not invent a separate editor page variant.

Use a versioned field asset and normalized `[0,1]` coordinates with a fixed canonical orientation. The display may rotate/mirror for the selected alliance, but serialize canonical coordinates. Letterboxing and viewport resizing must not stretch strokes or move robot positions relative to field features. Store vector stroke points, tool, semantic color, width and ordered object IDs. Robot markers use team identity and position/rotation; they are not baked into a screenshot.

Pointer capture gives smooth drawing; process coalesced pointer samples when supported and simplify redundant points without changing the path beyond a bounded tolerance. Treat touch drawing and scrolling deliberately: while drawing inside the field, prevent page scroll; outside the field, ordinary navigation remains usable. Multi-touch gestures must not accidentally become long scribbles. Pen/pointer tool support is optional until device-tested.

Undo/redo is local command history with grouped strokes and robot moves, not an HTTP call per point. Undoing after a save creates a new edited board state; it does not delete a server audit revision. After each completed stroke/object gesture, commit a local transaction. Debounce server autosave one second after the last edit, never sending more than once per second, and flush the local draft before close/background. A network flush cannot be guaranteed during OS termination; durable local state is the guarantee.

Use whole-board optimistic concurrency in draft 1. A conflicting remote save preserves both the local draft and latest server version, offering load-latest/keep-draft through the shared conflict pattern. Never merge overlapping vector operations by timestamp or silently overwrite another strategy editor. There are no live cursors or continuous collaborative streaming requirements.

**API:** `strategy.getBoard/saveBoard`; current ETag is board-specific. **States:** loading field asset, offline draft, storage full, conflict, invalid/oversized board, missing season asset, access revoked. **Acceptance:** STR-007–010 cover coordinate roundtrip, rotation, erase/undo/redo, interrupted autosave, local crash durability, conflict and accessibility alternatives. The default board payload ceiling is 1 MiB; report the limit before losing a local drawing.

## Partner notes

Notes displays one editable section for each partner on the selected alliance, in stable participant order. The sample Auto/Inactive text is example content, not generated advice. Each note is plain text, proposed maximum 4,000 characters, with local persistence and debounced save. Separate note resources allow two editors to update different partners without conflicting with the whole plan. The same note still requires a base ETag.

Keep the last focused text field visible above the keyboard. Back preserves a durable draft; a failed server save shows pending/error state. Source/team notes from Team Lookup remain distinct from this private match plan and must not be silently copied into a shared plan. New alliance-wide notes, comments, attachments or AI authoring controls require designs and are deferred.

**API:** `strategy.notes`, `strategy.getNote`, `strategy.saveNote`. **Acceptance:** STR-011–012 check per-partner identity, two-user edit conflicts, Unicode/length, keyboard layout and absence of note content from telemetry.

## Permissions, lifecycle and modularity

Plans and boards are workspace strategy data. Authorized analysts and leads with `strategy:write` can edit; readers need `strategy:read`. A plan is unique per workspace and match. A quick board is creator-private by default, with no unrequested sharing control. A personal quick board can be recovered from local draft when offline; creating it does not grant access to other users. Delete/rename/share controls absent from current Strategy designs are not added as user-facing workflows.

Plan data is independent from predictions. Prediction recomputation updates read models without altering notes/drawings. Schedule corrections reconcile participant identities explicitly: retain notes with their original team IDs and mark a replaced participant's note detached rather than displaying it under the replacement. **Proposed detail:** the existing tab shows a compact reconciliation notice; editing the revised plan requires acknowledging the schedule change.

**API:** `strategy.acknowledgeSchedule` records explicit acknowledgement in the existing notice; subsequent board/note writes atomically verify both the current schedule revision and that acknowledgement. **Acceptance:** STR-013 checks workspace and quick-board isolation; STR-014 checks schedule changes and model/plan independence. Use feature repositories for plans, boards and notes; a shared field renderer is independent of season assets and storage. Use MOT-004, MOT-007, MOT-013, MOT-016–019. Emit `strategy_plan_opened`, `strategy_alliance_changed`, `strategy_scenario_selected`, `whiteboard_opened`, `whiteboard_saved`, `whiteboard_conflict`, `strategy_note_saved` with IDs/enums/counts approved by analytics policy; never transmit text, strokes, coordinates or full private plans.
