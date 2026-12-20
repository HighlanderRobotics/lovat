# Lovat Dashboard for iOS and Android

The native Dashboard uses Expo SDK 58, React Native, and TypeScript. Each route has a home under `src/pages`. The named route stack retains the previous screen when opening a detail.

## Where code belongs

```
src/App.tsx                 startup, providers, dashboard shell and scene lifetime
src/pages/DashboardPage.tsx named route → screen dispatch
src/pages/<area>/           route screens: competition, forms, home, onboarding,
                            picklists, scouting, settings, and strategy
src/components/<area>/      cards, charts, dialogs, rows, and feature-specific UI
src/features/<area>/        domain models, hooks, and persistence rules
src/lib/api/<domain>.ts     named, typed API operations and endpoint construction
src/lib/api/client.ts       legacy Lovat API transport (Auth0 bearer token)
src/lib/api/session-client.ts v2 app transport (bearer + verified session binding)
src/lib/auth/auth[.web].ts  native and web Auth0 adapters
test/unit/<area>/          unit tests by product area and platform
assets/<area>/             icons and art by product area
```

Aim for 10–15 directly contained files per folder. At 15, group new work by responsibility or combine real duplicates; do not merge unrelated files just to hit the count. A test enforces the 15-file ceiling for source, unit and fixture tests, scripts, and shipped assets.

A page owns its route lifecycle and composes components. Move substantial UI or reused controls under `components`; do not import a page just to reuse part of it. Inline layout and route-local state can stay with the page. The page tree groups routes by product area, not screen size. Platform-specific controls retain their native and web files.

Call named methods from an API domain module. Put URLs, verbs, wire response types, and revision/idempotency headers in that layer, not in views or hooks. Both authenticated transports use the existing Auth0 adapters. The v2 transport also checks the verified Lovat session binding. The public team-color lookup is separate and does not receive Lovat credentials. Do not change which transport an endpoint uses merely to consolidate code.

Type checking rejects unused locals and parameters. Prefer a focused fixture for a changed route or shared behavior before moving on to the next area.

### Maintainability follow-ups

| Priority | Finding | Next change |
| --- | --- | --- |
| High | Mounted routes can keep data alive between screens. `useLoad` cancels work when its key changes, so a key must include the identity, event, and inputs that actually change the response. | Inventory the keys for team-scoped reads. Add a fixture that switches team/role on the same signed-in account before changing lifetimes or introducing a broad cache. |
| Medium | The Team Lookup overview still mounts score history while its panel is hidden, and the Data tab reads the entire forms catalog to locate matching responses. | Measure calls for Overview → Data → Matches. Gate requests by visible panels where it helps and consider a scoped forms lookup if the API supports it. Keep the existing response filters and chart behavior; do not replace the endpoint contract with guesses. |
| High | Match Detail, Analysis, Post-Match Review, and Scouter Reports duplicate report-key/station handling, and do not all validate the station range. | Extract one pure report-key parser and builder. Test red station 0, blue station 3, invalid stations, playoffs, and keys without stations. Keep report visibility and display text separate. |
| Medium | Form and scouting shift editors duplicate inclusive range checks. Only Forms currently checks for whole match ordinals. | Share the pure interval validation while preserving the different competition-level and permission rules. |
| Medium | Team Lookup and Rankings independently read the tournament’s qualification record. | Consider a shared, session/event-scoped read only after testing refresh and invalidation. Keep score and rank formats distinct where they represent different quantities. |
| Medium | The app shell still combines startup, transition rendering, and route dispatch; the authenticated browser smoke has nearly 800 lines. | Extract route/transition ownership and isolate fixture journeys incrementally. Preserve the existing session, reduced-motion, and Back tests rather than rewriting the shell at once. |

## Third-party notices

Open **Settings → Third-party licenses** in the app. See [the compliance inventory](compliance/README.md) for how to refresh notices and what remains to verify for a store build.

## Run locally

```sh
nvm use
npm ci
npm run check
npm test
npm run ios
# Or use npm run android.
```

The development build signs in through the existing Dashboard Auth0 client. It uses the staging API by default. Set `EXPO_PUBLIC_LOVAT_API_BASE` to change the API host. Team statistics and support messages use the App API v2 on that same host. These screens can verify the signed-in account once to establish the v2 session. The native build uses the existing Dashboard identifier and takes its place when installed with compatible signing.

## PostHog analytics

Native signed-in Dashboard builds can opt in at build time:

| Build variable | Value |
| --- | --- |
| `EXPO_PUBLIC_LOVAT_POSTHOG_KEY` | The PostHog **project token** (`phc_…`), never a personal or server-only API key. This value is public in the app bundle. |
| `EXPO_PUBLIC_LOVAT_POSTHOG_ENVIRONMENT` | `staging` or `production`. Set it for the build being shipped; missing or invalid values disable capture. |
| `EXPO_PUBLIC_LOVAT_POSTHOG_HOST` | Defaults to `https://us.i.posthog.com`; use `https://eu.i.posthog.com` for an EU project. |

Use the approved Lovat project if events should join existing Server data; use
a test project for fixture or release verification. After building, sign in
with a test account and open two different screens. Check Live Events for
`dashboard screen viewed` with `eventSource: dashboard-native` and the expected
environment. Screen failures emit `dashboard screen failed` with a constant
`RENDER_ERROR` code. Both events use the verified Auth0 account ID returned
by Lovat, so they can join existing Server events without making an extra
account request. The app does not change PostHog person properties.

Capture is off for web, browser fixtures, and signed-out screens. Events
contain screen type (not route parameters), app version, platform, and
environment. No team codes, report content, emails, tokens, raw URLs, or
exception messages/stacks are sent. GeoIP processing is disabled. Events
are batched in memory for best-effort delivery and discarded on sign-out;
the app never waits on telemetry and no retry or offline replay is performed.
The Server still owns API request telemetry.

## Developer benchmarks

Run `npm run bench` from `apps/dashboard/mobile`. It exercises the actual
schedule search, scouting coverage rows, team score history, and picklist
ranking and search against fixed synthetic tournament data. No credentials,
network, device, or production instrumentation are involved.

- `npm run --silent bench -- --json > /tmp/dashboard-bench.json` saves unrounded
  results, workload sizes, fixture version, and environment metadata.
- `npm run bench -- --quick` is a smoke run, not a performance baseline.

For before/after comparisons, use the same machine, Node version, fixture
version, and run settings; run both revisions several times without other
heavy processes. The median and p95 are calculated from batch averages per
operation, not individual request latencies. These measure Dashboard data
processing in Node, not API latency, native startup, rendering, or scroll
smoothness. Unit tests check the harness and fixture outputs without asserting
wall-clock timing.

## Parity status

The source of the port is the [Lovat 2027 Figma](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5775-3878) and the Svelte Dashboard on `origin/jackshim/dashboard-home-integration`.

| Area | Native flows in this branch | Remaining parity work |
| --- | --- | --- |
| Home and navigation | Tournament picker, event search, team autocomplete, upcoming matches, favorites, five tabs, back stack | Verify layout and motion on devices |
| Competition | Schedule, official rank, average score, record, alliance selections, match reports, flagging and timelines, Team Lookup with event-scoped robot photos, a sticky identity header, per-metric ranks, match report drill-down, and individual and aggregated custom form answers | Verify source switching, event and season coverage, and Team Lookup layouts on devices |
| Scouting | Schedule coverage with match focus, Scouters and Responses tabs, scouter history, add, rename, swipe-to-archive and restore, shift editing and station drag and drop, and QR import | Verify swipe, drag, scanner, and match focus on devices |
| Forms | Form search, create from scratch or template, template publishing and interactive previews, versioned question editor with bulk selection, form settings, team and match/alliance assignments, response search, and original answer detail | Verify native photo selection, signed-in edits, and assignment and response layouts on devices |
| Picklists | Weighted creation and preview, settings sheet, team breakdowns, local snapshots, unlock and reset, drag reorder, metric tags, search, sharing, and CSV export | Compare visual states and verify native drag and signed-in sharing |
| Strategy | Own-match plan list, qualification forecast tabs, matchup and fuel analysis, portrait phase whiteboards with team markers, undo and redo, alliance notes, and CSV sharing | Verify shared-board resume, native drag and drawing, and Strategy layouts on devices |
| Settings | Profile and account deletion, tournament selection, data sources, team email and verification, member rename, promotion and removal, API keys, season-scoped team statistics, support messages with local draft recovery, sign-out, and onboarding | Verify signed-in settings and onboarding; staging support delivery requires server-side email configuration |

Run `npm run export` to check the native JavaScript bundles for both platforms. A simulator or signed device build is still needed for visual and interaction verification.

## Browser parity preview

The browser preview uses bundled sample data only. It does not sign into Auth0,
read staging, or send a write. Do not deploy it as the real Dashboard.

```sh
npm run build:browser-preview
npm run serve:browser-preview
# Open http://127.0.0.1:4176
```

To run Chromium's desktop and phone checks, install the browser once with
`npx playwright install chromium`, then run `npm run test:browser-preview`.
Without the explicit preview flag, the browser build displays a sign-in
unavailable screen. Native iOS and Android keep their existing sign-in path.

### Authenticated browser build

Web sign-in is separate from the mock. Set these **public build settings** in
your shell or approved build system. Leave the preview flag unset for this
build. Never put an Auth0 client secret into an Expo public setting.

| Setting | Value |
| --- | --- |
| `EXPO_PUBLIC_LOVAT_BROWSER_AUTH_ORIGIN` | The exact approved browser origin. |
| `EXPO_PUBLIC_LOVAT_BROWSER_AUTH0_DOMAIN` | The existing web client's Auth0 hostname, without a scheme or path. |
| `EXPO_PUBLIC_LOVAT_BROWSER_AUTH0_CLIENT_ID` | The existing SPA client ID, not the native app ID. |
| `EXPO_PUBLIC_LOVAT_BROWSER_AUTH0_AUDIENCE` | The audience used by the intended Lovat API. |
| `EXPO_PUBLIC_LOVAT_API_BASE` | The explicitly selected API origin. |

Build with `npx expo export --platform web`. The current web adapter uses the
SPA client's Authorization Code flow with PKCE and stores credentials in memory.
The app fails closed if configuration is missing or the origin does not match.
The callback and logout URLs are the configured origin. Before serving this on a
real host, verify the existing Auth0 callback/logout/web-origin allowlists and
the API's CORS allowlist, then exercise sign-in and sign-out using an approved
test workspace. No Auth0 settings are changed by this application code.
#### Verified browser sessions (sandbox only)

Set `EXPO_PUBLIC_LOVAT_BROWSER_APP_V2=1` only when using the separate sandbox
Auth0 tenant and an HTTPS sandbox API with the v2 App API enabled. This opt-in
uses the same server-issued nonce and PKCE flow as Tauri's sandbox browser
adapter. Access and session tokens stay in memory; after a browser reload you
must sign in again. Reverification must use the same account, and never
replays a saved support draft automatically.

Before enabling on a hosted build, verify that the API allows the browser's
exact origin and the `Authorization`, `Content-Type`, `X-Lovat-Session`, and
`Idempotency-Key` headers. Confirm that the sandbox SPA client is allowed for
challenge registration and exercise sign-in, team totals, revocation and support
with a test account and a support stub. The local command
`npm run test:browser-auth -- --verified` uses intercepted responses, not a
deployed tenant, and does not deliver mail. The ordinary SPA sign-in path is
unchanged when the flag is off.

### Verify an iOS distribution archive before upload

Expo SDK 58 has a [minimum of iOS 16.4](https://docs.expo.dev/versions/v58.0.0/).
That is higher than the previous Dashboard's iOS 15.0 minimum. Confirm the
support change before release; do not set the expected minimum to 16.4 just to
make the check pass.

On macOS, check the signed Xcode archive against the release's approved minimum
and the existing app's Apple Developer team ID:

```sh
python3 scripts/check-ios-archive.py /path/to/Dashboard.xcarchive \
  --expected-min-ios 15.0 --team-id YOUR_TEAM_ID
```

The check reads the host and widget signatures and embedded provisioning
profiles, checks the shared App Group and build numbers, and verifies the
archived deployment targets. It does not export, re-sign, upload, or install.
Run the metadata tests with `python3 -B test/check_ios_archive_test.py`.

The React Native app uses the existing Dashboard bundle ID. On an owned test
device, verify a clean install and then separately install over the supported
Tauri build without deleting it first. Use a test account to verify reauth,
preservation or recovery of pending data, and sign-out. On iPhone, start the
next-match Live Activity, return from the background, dismiss it, and verify
sign-out ends tracking. The tracker does not receive push updates. Repeat the
installation check with the exact exported build; an archive check is not an
installation test.

### Native QA: chart, navigation, and Collection QR

Start with the read-only browser smoke test to check the fixture routes. For
native verification, use a simulator or an owned test phone/tablet on an
approved test workspace. Do not sign in to production for this checklist.

- In Team Lookup, tap the first and last qualification scores, drag sideways,
  then start a vertical swipe on the chart. The drag changes the reading; the
  vertical gesture should still scroll. With a screen reader, adjust the chart
  one match at a time and confirm both scores are announced.
- Verify a phone gets the bottom tabs and a wide tablet gets the sidebar. Resize
  the tablet window across the breakpoint and confirm the open page stays put.
- On a camera-capable test device, deny camera permission and then restore it
  from Settings. Generate a synthetic report in Collection, include notes with
  `&`, `#`, `+` and an emoji, and make the QR cards small enough to split the
  report. Scan out of order and repeat a frame. The counter must not double-count
  and the preview must show the right team and match. Scan one frame from a
  different report during assembly; the original scan must stay intact.
- Stop at the preview unless the test API and team are confirmed. If testing upload
  with those safeguards, verify the original report UUID is unchanged and only
  one server record exists after a retry. The server still authorizes the scouter.

### React Native branch CI

The `Dashboard React Native CI` workflow checks each pushed rewrite commit that
changes this app or its workflow. It uses the app's locked dependencies and
Node pin, runs unit tests and Chromium fixture journeys (both auth paths use
intercepted services), and exports the iOS and Android JavaScript bundles. It
runs on Linux and does not sign, install, upload, or deploy anything. The
separate `Dashboard native integration` workflow still tests Flutter.


## Transition release checks

Mobile push/back uses the platform stack. The Magnolia navigation controls stay
inside scenes with stable bounds, and root tabs share a fixed dock. Browser
smoke covers duplicate pushes, outgoing Home height, and Schedule state on back;
it does not verify native gesture feel.

Compare older and candidate release builds on the same device with the same
sample tournament. Cold-open Home, rapidly tap **Matches**, open a completed
match, and return to the same Schedule scroll/filter. On iOS, partially drag
from the left edge and cancel, then complete the swipe; on Android, repeat with
system Back. Repeat with Reduce Motion and slow loading. No blank frame, doubled
screen, lost scroll/filter, or jump in header/dock layout should occur.
