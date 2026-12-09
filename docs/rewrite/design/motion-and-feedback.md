# Animation, effects and feedback catalog

Motion must explain an action or preserve spatial context. These are proposed centralized behavior defaults for the current designs. Implement through Magnolia-compatible shared helpers and CSS tokens; do not tune one-off springs per page. Use the existing rewrite's shared tab highlight/collapse direction where applicable. [Current motion conventions](https://github.com/HighlanderRobotics/lovat/blob/theodoreei/dashboard-tauri-svelte/apps/dashboard-tauri/FEATURE_STRUCTURE.md)

## Timing tokens

Use a single scale: `instant: 0 ms`, `fast: 120 ms`, `normal: 180 ms`, `enter: 220 ms`, `large: 280 ms`. Suggested easing: standard `cubic-bezier(0.2,0,0,1)`, exit `cubic-bezier(0.4,0,1,1)`. These are application defaults, not measured Magnolia token values. Motion duration is not a delay before applying state. Animate transform/opacity where possible, cancel interrupted transitions, and restore natural layout afterward.

## Required catalog

| ID | Where/effect | Behavior | Reduced motion |
| --- | --- | --- | --- |
| MOT-001 | Native splash and app startup | Bundled Lovat mark/background; coordinate OS splash dismissal with first app paint; 120–180 ms fade when ready; no forced hold or repeated splash on ordinary navigation | Immediate reveal |
| MOT-002 | Page push/pop | 180–220 ms small directional translation plus opacity; direction follows hierarchy; do not move fixed dock; cancel safely on rapid Back | Immediate content switch with focus update |
| MOT-003 | Bottom navigation highlight | One persistent highlight moves between measured tab bounds; preserve DOM identity and selected state | Instant highlight move |
| MOT-004 | Tabs/segmented controls | Shared 180 ms highlight and short panel fade; independent focus ring; stable group key | Instant selection and panel |
| MOT-005 | Button/row press | 120 ms semantic pressed fill; optional icon-scale feedback within a stable hit area; no content jump | Fill change only |
| MOT-006 | Dialog/menu/sheet | 180–220 ms opacity and small offset; scrim fades; focus trap begins immediately, backdrop blocks input | Immediate overlay |
| MOT-007 | Expand/collapse | 180 ms measured height/clip for report groups, form coverage and contribution sections; preserve scroll anchor; abort safely | Immediate layout |
| MOT-008 | Loading skeleton | Correct page geometry; low-contrast 1.2 s shimmer only while genuinely loading; stop offscreen/background; no shimmer over readable cached content | Static skeleton |
| MOT-009 | Inline spinner/progress | Spinner only for indeterminate operation, determinate progress for known export bytes/work; retain action label and width | Static busy icon/text or determinate bar |
| MOT-010 | Success/error notice | 180 ms entrance; success auto-dismiss after about 4 s unless focus/interaction requires longer; errors remain actionable; accessible live announcement once | Immediate notice |
| MOT-011 | Picklist drag/reorder | Grab handle feedback, neighboring rows translate over 120–180 ms, drop settles without bounce; autoscroll near edges; update rank accessibly | Immediate row placement; move up/down controls remain |
| MOT-012 | Selection/bulk mode | Color/check changes; toolbar transition keeps list position and announces selected count | Instant toolbar and check state |
| MOT-013 | Charts/heatmaps | Optional 180–280 ms first-reveal fade; preserve axes while scope changes; stable tooltip/crosshair; no repeated bar growth on every refresh | Immediate accurate chart |
| MOT-014 | Metric refresh | Brief semantic highlight when a visible value changes; show the actual new number immediately | Text updates without flash |
| MOT-015 | Image loading/gallery | Reserved aspect ratio; neutral placeholder to image fade; no scale jump; manual gallery transition only | Immediate image |
| MOT-016 | Whiteboard | Ink follows pointer immediately; no smoothing that adds perceptible lag; robot drag uses direct manipulation; undo/redo changes exact state | Same direct manipulation |
| MOT-017 | Refresh/offline/save status | Compact status transition, no shifting section height; reconnect does not wipe the page; save indicator follows local/server state | Immediate status |
| MOT-018 | Focus/error discovery | Scroll invalid field into view with bounded motion, then focus; do not shake the entire form or repeatedly steal focus | Immediate scroll/focus |
| MOT-019 | Native haptics | Light optional feedback for accepted selection, drag pickup/drop and confirmed save; one pattern for error; obey OS/user setting; adapter no-op on web | Independent setting; no dependence on animation |

## Visual effects

Use the frame's restrained accent, raised surfaces and alliance tints. Gradients belong to designed alliance/prediction/metric contexts, not every card. Preserve sufficient text contrast over colored surfaces. Use subtle overlay shadows/scrims for elevation. Avoid continuous glow, particle effects, confetti, parallax, rotating logos and decorative number count-ups in analytical views. The user needs stable numbers while comparing teams.

An optional first-install brand animation may be explored later, but is not a launch prerequisite. It must never delay data access, replay on every app resume or substitute for a loading state. Do not download a heavyweight animation runtime for a simple logo fade.

## Lifecycle and testing

Stop repeating animation when the app is backgrounded or the element is outside the visible viewport. Respect `prefers-reduced-motion` and platform accessibility preferences on startup and when they change. No motion may be required to understand success, failure, selected alliance or rank changes.

Automated checks verify final state, interrupted transitions, rapid tab changes, reduced motion, focus and stable dock identity. Device checks verify low-end frame pacing, scroll/keyboard interaction and whiteboard latency. Screenshot tests freeze time and animations; separate interaction tests prove the animations do not hide content or block input. Motion is accepted by observable behavior and frame performance, not an exact count of transition properties.
