# Dashboard rewrite parity

The release target here is **iOS and Android**. Compare the mobile flows with the Tauri Dashboard at
[`007bf14`](https://github.com/HighlanderRobotics/lovat/tree/007bf14f53a8b268c54666fd66b70da2bf1af0d3/apps/dashboard-tauri).
The goal is equivalent behavior and Magnolia layouts, not literal pixel equality where native controls differ.
Having a route, compiling TypeScript, or exporting a bundle does not by itself establish parity.
Do not activate the static Homework or Live Draft mocks as part of a port.

| Area | React Native port | Still open |
| --- | --- | --- |
| Home and competition | Home cards, search and controls use the published Magnolia React Native v2 package; Home tolerates sparse schedules and older saved preferences. Home match sequence, official and labeled predicted scores, searchable schedule with same-session reconnect fallback, per-station scouting coverage, playoffs, rankings, named ranking bonuses, match forecasts, grouped scouting reports and ordered timelines, post-match alliance stats and notes | Compare home and the pre/post results controls on device; verify the hosted schedule actually supplies official alliance breakdown fields. Missing stats stay unavailable. Verified report summaries and missing timelines with read-only fixtures; verify actual report flag behavior and source filters separately. Check playoff backups, upcoming matches, mixed scouting coverage and long team names. Never infer a live match from an unfinished schedule row. |
| Team Lookup and forms | Team data, validated qualification records, scrub-able official qualification scores, metric breakdowns, event-scoped metric standings, match drill-down, form editor, response detail, photo carousel, full-screen viewing and durable recovery for form edits, creation, duplication and template publishing | Verify restart after an ambiguous save, role loss, and a revision conflict on device. Verify native chart tap, horizontal drag, vertical scroll and screen-reader adjustment on a phone; Chromium verifies keyboard and pointer. Compare form interactions at phone sizes. |
| Scouting | Coverage, paired blue-left/red-right shift editing, Scouters, flagging, offset-based Collection QR reassembly and upload. The native preview mounts only on the active scanner route while the app is foregrounded and permission is granted. | Verify multiline shifts, search, multiple scouts, native camera permissions, QR image capture and report upload using controlled test data. QR reassembly is verified with synthetic Collection wire payloads. |
| Picklists and Strategy | Weighted/manual picklists, browser comparison table with pinned Rank/Team, weighted contributions and manual reordering, saved lists, CSV, predictor, lineups, portrait whiteboards with browser keyboard marker movement and durable save queues and alliance-note recovery | Verify team-scoped sharing, notes, drag/drawing and reconnect/conflict behavior. Compare both clients' visible error and recovery states. |
| Settings and onboarding | Native sign-in, data-source selectors, role-dependent account/team controls and export | Verify sign-in return, role changes, saved sources and CSV on signed devices. Do not send live support mail or change real records just to test. |
| Native integration | React Native navigation, camera, share sheet, and opt-in iPhone match-tracker Live Activity | Verify a signed iPhone can start the tracker, refresh on foreground, respect dismissal and stop on sign-out. Tracker updates are local to the app, not background push. Verify deep links. Signed archive checks and owned-device clean install/upgrade are required before claiming release parity; Expo SDK 58 raises the previous iOS 15.0 baseline to at least 16.4. |
| Larger screens | Native wide-window left navigation and compact phone dock, with tablet support enabled; browser fixture preview and local CSV/JSON downloads | Verify installed tablet layout, Safari downloads and live Auth0 sign-in on an approved origin. The opt-in sandbox v2 flow covers team totals and support against intercepted services only; confirm sandbox API availability, CORS, and approved client configuration before rollout. Desktop packaging remains separate. Tauri’s desktop navigation is the visual reference; the existing Tauri staging app stays separate. |

For every completed slice, record automated tests plus the outcome on a simulator or
signed device when it involves rendering, native gestures, permissions, sign-in, file
sharing or a native extension. Use a test workspace to verify writes, then reload and
confirm the stored state and that no duplicate write was created. Leave gaps open until
the equivalent behavior is verified.

## Installed Android evidence

The [Android 35 fixture run](https://github.com/HighlanderRobotics/lovat/actions/runs/49066004030)
on commit `648e3e7` passed the install and verified Home, the expected
weighted-picklist value, and all 35 navigation targets. These include Team Lookup
from a Home match card, pre/post-match, a raw report, scouting shifts, forms, Strategy
and Settings. This is sample navigation without network permission; real login,
camera capture, writes, device gestures and exact visual parity are not covered.

## React Native code audit

- Home was mounting all five tab trees at startup. Build only the active stack and
  visited tabs, preserving tab state and the departing scene during transitions.
  Rebuild the roster index only when the roster or rankings change.
- Home, Match Detail and Strategy now share the prediction response contract.
  A successful HTTP response with “not enough data” is an empty state, not a
  lineup. Alliance Viewer sends the three parameter names required by the API.
- Team Lookup now fetches Metrics, Breakdowns, or Notes only when selected;
  custom forms bypass those requests. Memoize the team schedule and chart points.
- Overlapping prediction screens share one in-flight read within the same
  account, team, role, event and source-rule generation. Cancel each subscriber
  independently and discard completed results; changing source rules cancels the old reads.
- Match Schedule mounts a window of variable-height cards instead of building every
  row at once. Search still covers the full schedule; search and level controls
  stay fixed while scrolling. Schedule and Team Lookup share the team membership test.
- Scouting coverage indexes the start/end of shifts once and reuses the grouped
  rows when the match details dialog opens. Unconfirmed schedules still hide
  the station grid; the grid itself is not yet virtualized.
- The active tournament and data source pickers share a debounced catalog query.
  Whitespace-only changes don't restart the request; new filters reset paging
  and old results can't be selected as matches for a pending query.
- Manual picklists ignore no-op moves and only offer Save for a changed order.
  Phone rows retain original ranks during search without rescanning the order.

Tests count mounted scenes and verify tab state, scoped preview navigation,
alliance parameter names and a no-data prediction. These are not device timings.

## Mobile replacement gates

Desktop packaging and hosted web are not release gates for this mobile app.
Browser fixtures are a way to test shared UI, not a substitute for device QA.

- **Real data and shared edits:** Automated tests use fixtures. Before
  rollout, verify native sign-in with an approved sandbox account, then
  exercise team/source filtering, real form and report payloads, role changes,
  and conflicting shared edits. Schedule retries retain only an in-memory
  copy of match numbers, teams and official scores; scouting coverage is hidden
  until refreshed. Cold offline launch is not covered. The per-shift editor uses the supported legacy
  API; Tauri's bulk shift save relies on a tournament-level PUT contract not
  implemented in the server at the comparison baseline. Do not emulate an
  atomic bulk save with a series of individual writes.
- **Device and distribution:** Unsigned Expo exports check JS bundles, not
  installation. Test a signed upgrade over Tauri and a clean install, camera
  permissions and real multi-code Collection imports, deep-link/sign-in
  return, share sheets, iOS Live Activity, and Android/iPad layout and touch.
  The minimum iOS raise and Apple team/App Group checks must be resolved
  before releasing a replacement under the existing app identifier. Unsigned
  project generation confirmed the iOS 16.4 minimum and matching generated App
  Group declarations; it did not check signing. Generated Android Gradle still
  uses debug signing and version code 1. Before distribution, use the existing
  release signing path and a store-approved build number/version code on each
  platform; do not upload the generated defaults.
- **Intentional exclusions:** Homework and Live Draft remain static.

### Installed Android fixture

The branch's **Dashboard Android installed fixture** workflow builds a standalone
APK from the exact pushed revision on Linux, installs it in a hardware-accelerated
Android emulator, and opens a weighted picklist with sample data. The fixture is
generated only from a disposable source archive. Its separate application ID
cannot replace the public app; the merged APK must have no Internet permission.
It is not distributed or stored as an artifact. A pass checks native launch and
screen navigation, not real sign-in, a physical camera, or an upgrade of the
public Play Store build.

Android Dashboard temporarily opts out of the predictive system Back animation.
React Native 0.88.2 does not deliver the custom stack's Back callback on API 35
with predictive Back enabled ([upstream issue](https://github.com/react/react-native/issues/58407)).
The installed fixture checks the packaged opt-out, the Data Source and QR scanner
Back routes, and normal system Back on Home on API 35 and 36. Re-enable the
animation only when all these routes pass with predictive Back enabled.
