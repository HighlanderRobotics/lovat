# Accessibility requirements

Target WCAG 2.2 AA for the web content, with real VoiceOver and TalkBack checks for the native webviews. The standard is a baseline; it does not replace platform testing. [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [dragging alternatives](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html), [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)

## Required behavior

- Use real buttons, links, form inputs, lists, headings and tab semantics. Decorative SVGs are hidden from accessibility APIs; meaningful icons receive names through their controls.
- Every icon-only action has a specific label: team favorite, edit question, more picklist actions, erase stroke, close whiteboard. Repeated rows include resource context in accessible names.
- All functionality is keyboard operable. Tabs use roving focus, dialogs trap focus and return it, Escape closes nondestructive overlays, and browser/native Back remains predictable.
- Visual focus is visible and not obscured by sticky headers, dock, keyboard or modal footer. Do not remove an outline to match a screenshot.
- Use at least 48 CSS-pixel touch targets in the application where feasible. Preserve gaps and avoid overlapping invisible hit regions; compact icons can sit inside larger buttons.
- Text remains usable at 200% scaling and with native larger text. Names and status copy wrap; fixed-height labels cannot clip crucial content.
- Status and alliance color have text/symbol equivalents. Chart series use labels/patterns; positive/negative changes include signs and words. A win is not indicated only by bold or green.
- Inputs use visible labels, associated helper/error text, appropriate keyboard type and autocomplete. Screen readers receive required/invalid/busy states accurately.

## Data visualization

Every chart has a plain-language summary, units, scope, sample size and an accessible representation of its relevant values. The user can select a point/bar with touch and keyboard; tooltips are not hover-only. Missing samples are gaps, not zero. Heatmaps need a legend, descriptive regions and a table/summary alternative.

Match scores are announced with alliance names, numbers and official/predicted status. RP explanations distinguish earned points from unknown/not applicable. Rankings state scope and direction. Changes in server data do not repeatedly announce the entire page.

## Reordering and drawing

Picklist and assignment dragging always has non-drag alternatives such as move up/down or a target selector. Controls preserve the focused item after reordering and announce its new position.

Whiteboards must support accessible tool names, selected color/tool state, keyboard undo/redo and movable robot objects through alternative position controls where needed. Freehand drawing itself cannot be fully represented by a button list; the plan's partner notes provide a text planning surface. Do not claim canvas accessibility is complete because the toolbar is labeled. The exact alternative for field annotations is a design review gate before broad release.

## Announcements and motion

Use polite live regions for save status and selection counts; assertive announcements only for a blocking error requiring immediate attention. Announce a status once per meaningful change. Loading skeletons are decorative; the region has one loading label. Reduced motion makes decorative transitions immediate without removing feedback.

## Acceptance evidence

Each page receives automated semantic checks plus a manual checklist on real devices for reading order, focus, touch targets, text scaling, keyboard and orientation. Test a complete Home → Team → Match → Report journey, form edit/validation/save, picklist reorder, settings member action, and whiteboard/notes flow. Record specific failures and device/OS/build; an automated accessibility score alone is not a release signoff.
