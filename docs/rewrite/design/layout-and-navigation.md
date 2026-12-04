# Layout, navigation and interaction conventions

## Mobile geometry

Design against the current 393 px wide frames, then verify at 320, 360, 393 and 430 CSS-pixel widths and landscape. Content is normally a single column with a 16–24 px token-based horizontal inset matching the frame. Account for top/bottom safe areas; do not fake the operating system's status bar or add the Figma clock as app content.

Sticky headers and primary actions reserve space in the scroll content. The last picklist weight, form question or settings row must remain reachable above the action/dock. The keyboard can reduce the visual viewport; scroll the focused field and its error into view without detaching the persistent app structure. A modal footer must not cover its input on a small phone.

Page title, app header and section heading are different semantic levels. Long names wrap or truncate within bounded areas; full accessible labels remain available. Tables use deliberate column priorities: team number, score/rank and state stay visible; long nicknames may truncate. Do not shrink all text to fit an arbitrarily long row.

## Navigation map

| Root/entry | Designed destinations | Return context |
| --- | --- | --- |
| Welcome/onboarding | Provider auth, display name, team finder, code/claim, contact verification, source introduction | Server-confirmed account step; no private workspace history |
| Home | Schedule, rankings, alliances, Team Lookup, Match detail, Settings via profile | Current event, list sort/filter, scroll |
| Team Lookup | Overview, Data sections, Matches, metric/breakdown detail, form response and report detail | Team, season, sources, build, selected tab |
| Scouting | Schedule coverage, roster, responses; reused Forms shift editor for Admin | Event, tab, shift, scouter/report filters and scroll |
| Forms | Library, create/template, Questions, Coverage/Assignments/Shifts, Responses, Settings | Form ID/version, draft, active tab and filter |
| Picklists | Library, create/edit weights, list, settings menu, team contribution | Picklist ID, list mode/order, selected team, scroll |
| Strategy | Saved plans, match overview, Whiteboards, Notes, Quick Whiteboard, Match Predictor, Alliance Viewer, Predicted Rankings | Event/match, alliance, phase, hypothetical slot selection and scroll |
| Settings | Current event/sources, member management/profile, keys, export, contact | Settings selection and draft state |

This map lists designed destinations, not universal permissions. Apply the [admin/member policy](../architecture/auth-and-permissions.md#roles-and-capability-policy) at both navigation and resource boundaries. Members retain the read paths for authorized Forms, Picklists and Match Strategy; creation, editing, publishing, sharing, reordering, assignments, drawing and note-save actions are admin-only. Hide prohibited action launchers and keep readable information interactive for inspection. Features with no member access, including workspace administration and API keys, are absent from their navigation and denied on direct entry. A member's own profile, preferences, favorites, private report flags, sessions and contact flow remain explicitly permitted self-service.

Reusable Magnolia controls receive explicit read-only/disabled/action capabilities rather than embedding role-name comparisons. Read-only text remains selectable and charts/boards retain accessible inspection, pan/zoom and navigation. A disabled explanatory action must have an accessible reason; do not make an entire readable page inert or show an editor with a permanently failing Save button. Route mounting, editor initialization and autosave subscriptions must not create or alter a shared resource for a member.

The Scouting dock and designed Strategy tools are now in scope, subject to current capabilities and model availability. Undesigned destinations (scouter detail, QR ingestion, prediction evaluation, Sessions, standalone event browser/details and bracket) remain feature-gated. Preserve the visual review reference, but production navigation cannot expose dead active buttons. Prefer an unavailable disabled control with an accessible explanation until the destination is in scope; do not silently route it to an unrelated page. This is a temporary release treatment to resolve with the product/design owner before enabling the complete dock.

## Back, close and selection

Back from a detail page restores the exact originating list. Opening the same team from a picklist and from Home must not share an incorrect stale return path. Deep links without history go to the registered parent. Dismissing a dialog returns focus to its trigger. Back while an authorized admin is editing either preserves an explicit draft or asks to discard; each page defines which. Closing an edited whiteboard saves the admin's draft locally before returning and shows pending network status on the parent. Closing or leaving a member's read-only board creates no draft, save request or pending-sync indicator.

Tabs change a resource view, not the underlying resource identity. Source/event selections are applied only by the designed Apply action; Cancel leaves saved scope untouched. Select all stores `{mode:"EXCLUDE",items:[]}` for the relevant source rule, evaluated only against eligible authorized choices. An empty `{mode:"INCLUDE",items:[]}` is a valid no-sources selection, not a request to widen access. Preserve the rule mode while toggling staged selections; follow the canonical [source contract](../api/conventions.md) rather than replacing rules with nullable arrays. List search and selection do not use row positions as identifiers.

## Forms and validation

Validate after first blur or attempted submit, then update errors while the user fixes them. Associate errors with visible field labels. Keep a stable primary-action width while saving. Disable duplicate submit, not the entire screen; Back behavior must be explicit during a request with unknown outcome. Mark required fields in accessible text and do not rely on placeholder labels.

Explicit Save pages do not submit on every keystroke. Autosaving pages show local and remote status. Destructive actions use the designed confirmation pattern and name the affected resource/count. Do not show success until the appropriate local/server boundary has actually completed.

## Shared state presentations

| State | Presentation |
| --- | --- |
| First load without cache | Geometry-matched skeleton; preserve navigation and heading |
| Revalidation with usable cache | Keep content; subtle refresh/freshness indicator |
| Empty | Page-specific explanation and relevant existing action |
| Filtered empty | Explain that the current filters match nothing; offer clear/change filters |
| Partial | Render available sections; identify missing sources/coverage without blocking the whole page |
| Offline cache miss | Explain that this data is not on the device and requires a connection |
| Permission lost | Remove inaccessible content and editing controls, retain only authorized context |
| Failed save | Keep draft, inline error and Retry; no success toast |
| Conflict | Existing page banner/dialog; preserve draft and offer latest version |

An admin-to-member change can preserve an authorized read-only view while removing edit controls; it need not erase still-readable content. Block pending editor commands and isolate their unsent drafts. An old response, cached capability or restored route cannot reactivate editing. Features with no remaining read access lock their content according to the shared revocation policy. These are states of existing pages, not additional permission-management screens.

## Larger surfaces

Use flexible content containers and platform-neutral stores now. At tablet/desktop widths, center a readable mobile composition rather than stretch controls across the whole display. Dedicated navigation rails, master/detail layouts, dense tables and multi-panel analytics await current designs. This limitation is compatible with a shared cross-platform codebase; it is a design sequencing choice.
