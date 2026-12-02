# Layout, navigation and interaction conventions

## Mobile geometry

Design against the current 393 px wide frames, then verify at 320, 360, 393 and 430 CSS-pixel widths and landscape. Content is normally a single column with a 16–24 px token-based horizontal inset matching the frame. Account for top/bottom safe areas; do not fake the operating system's status bar or add the Figma clock as app content.

Sticky headers and primary actions reserve space in the scroll content. The last picklist weight, form question or settings row must remain reachable above the action/dock. The keyboard can reduce the visual viewport; scroll the focused field and its error into view without detaching the persistent app structure. A modal footer must not cover its input on a small phone.

Page title, app header and section heading are different semantic levels. Long names wrap or truncate within bounded areas; full accessible labels remain available. Tables use deliberate column priorities: team number, score/rank and state stay visible; long nicknames may truncate. Do not shrink all text to fit an arbitrarily long row.

## Navigation map

| Root/entry | Designed destinations | Return context |
| --- | --- | --- |
| Home | Schedule, rankings, alliances, Team Lookup, Match detail, Settings via profile | Current event, list sort/filter, scroll |
| Team Lookup | Overview, Data sections, Matches, metric/breakdown detail, form response and report detail | Team, season, sources, build, selected tab |
| Forms | Library, create/template, Questions, Coverage/Assignments/Shifts, Responses, Settings | Form ID/version, draft, active tab and filter |
| Picklists | Library, create/edit weights, list, settings menu, team contribution | Picklist ID, list mode/order, selected team, scroll |
| Strategy | Match overview, Whiteboards, Notes; Quick Whiteboard editor | Event/match, alliance, selected phase, prior scroll |
| Settings | Current event/sources, member management/profile, keys, export, contact | Settings selection and draft state |

The Scouting dock destination and undesigned Strategy tools remain feature-gated. Preserve the visual review reference, but production navigation cannot expose dead active buttons. Prefer an unavailable disabled control with an accessible explanation until the destination is in scope; do not silently route it to an unrelated page. This is a temporary release treatment to resolve with the product/design owner before enabling the complete dock.

## Back, close and selection

Back from a detail page restores the exact originating list. Opening the same team from a picklist and from Home must not share an incorrect stale return path. Deep links without history go to the registered parent. Dismissing a dialog returns focus to its trigger. Back while editing either preserves an explicit draft or asks to discard; each page defines which. Closing the whiteboard saves locally before returning, and shows pending network status on the parent.

Tabs change a resource view, not the underlying resource identity. Source/event selections are applied only by the designed Apply action; Cancel leaves saved scope untouched. Select all means all eligible choices in the documented scope, not all private records the application knows about. List search and selection do not use row positions as identifiers.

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

## Larger surfaces

Use flexible content containers and platform-neutral stores now. At tablet/desktop widths, center a readable mobile composition rather than stretch controls across the whole display. Dedicated navigation rails, master/detail layouts, dense tables and multi-panel analytics await current designs. This limitation is compatible with a shared cross-platform codebase; it is a design sequencing choice.
