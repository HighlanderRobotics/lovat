# Lovat Dashboard for iOS and Android

The native Dashboard uses Expo SDK 58, React Native, and TypeScript. Each of the five tabs lives in a feature module under `src/features`. Shared native controls live in `src/components`. The navigation stack uses named routes in `src/lib/navigation.ts` and retains the previous screen when opening a detail.

## Run locally

```sh
nvm use
npm ci
npm run check
npm run ios
# Or use npm run android.
```

The development build signs in through the existing Dashboard Auth0 client. It uses the staging API by default. Set `EXPO_PUBLIC_LOVAT_API_BASE` to change the API host. The native build uses the existing Dashboard identifier and takes its place when installed with compatible signing.

## Parity status

The source of the port is the [Lovat 2027 Figma](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5775-3878) and the Svelte Dashboard on `origin/jackshim/dashboard-home-integration`.

| Area | Native flows in this branch | Remaining parity work |
| --- | --- | --- |
| Home and navigation | Tournament picker, event search, team autocomplete, upcoming matches, favorites, five tabs, back stack | Verify layout and motion on devices and cover the onboarding variants |
| Competition | Schedule, official rank, average score, record, alliance selections, match reports and flagging, Team Lookup, metric and breakdown detail | Verify season-specific scores and report timelines. Finish source-team and tournament scopes, aggregated custom form answers, and per-metric ranking |
| Scouting | Match focus, scouter search, add, rename, archive, and restore | Shift editing with drag and drop and the QR scanner handoff |
| Forms | Form search, create, settings, question editor, assignment readout, response drill-down | Publishing, templates, previews, and assignment editing |
| Picklists | Manual create, reorder, and save. Weighted rankings, weights, and score breakdown | Match the weighted flags, filter, and drag gestures |
| Strategy | Own-match plan list, qualifier forecast, matchup tools, and phase whiteboards | Complete alliance notes, field markers, strategy overview, and CSV export |
| Settings | Profile, tournament selection, favorites, and sign-out | Team and account administration, API keys, and onboarding |

Run `npm run export` to check the native JavaScript bundles for both platforms. A simulator or signed device build is still needed for visual and interaction verification.
