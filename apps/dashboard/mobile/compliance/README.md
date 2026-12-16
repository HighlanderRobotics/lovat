# Third-party notices for the React Native Dashboard

In the app, open **Settings → Third-party licenses**. The full notice texts are bundled with the app and do not require a network request. The canonical copy is [the versioned notice catalog](../src/features/compliance/third-party-notices.json); use its package records to find text IDs in the `texts` object. Identical license texts are stored only once. The [package selection](package-selection.json) records why each npm package was included.

## What this inventory covers

- npm dependencies observed in release-mode Expo sourcemaps for iOS, Android, and authenticated web, direct npm dependencies, and npm modules selected by Expo/React Native autolinking. Autolinking may include development modules; this is not a claim that each module appears in each store binary.
- The web barcode decoder: the pinned `zxing-wasm` package, its wrapper's license, and the license for its exact ZXing-C++ revision. The WASM resource is loaded separately and is not visible in Metro's package list.
- License, copyright, and notice files shipped with those packages. For missing package files, the generator uses version-specific upstream sources, including [Callstack Slider v5.2.1](https://github.com/callstack/react-native-slider/blob/v5.2.1/LICENSE.md), the [React Native revision for normalize-colors 0.74.89](https://github.com/facebook/react-native/blob/a2066d730d933126bbf7055f4e47c575936e62f3/LICENSE), [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp/blob/16f1d281f280700abb73ea14b16f6af197a98a09/LICENSE), and the [ZXing wrapper v3.1.9](https://github.com/Sec-ant/zxing-wasm/blob/v3.1.9/src/cpp/LICENSE).

The Highlander Robotics Magnolia packages declare `UNLICENSED` in their published metadata. They are project-owned dependencies, not third-party open-source entries. This notice does not change their license or grant permissions.

## Regenerate and verify

Run from `apps/dashboard/mobile` with the pinned Node version and a clean `npm ci`. Export iOS, Android, and the authenticated web variant to one temporary directory, with external sourcemaps. Use the documented public web settings to select that variant (placeholder origins/account data are sufficient for this offline export); set `EXPO_PUBLIC_LOVAT_BROWSER_APP_V2=1` and leave preview off. No live API request is required. Do not publish the temporary bundles or sourcemaps.

```sh
npm run export -- --platform web --source-maps external --output-dir /tmp/dashboard-license-export
npm run licenses:generate -- /tmp/dashboard-license-export
node scripts/third-party-notices.mjs --verify-bundles /tmp/dashboard-license-export
npm run licenses:check
```

Review the package-selection and notice diffs before committing. Re-export when dependency or native module selection changes, including when a source edit starts bundling a previously unused transitive package. The regular test suite checks that the committed catalog still matches the npm lockfile and the reviewed license text sources.

## Still required for store release review

This is a dependency-notice inventory, not a signed-build compliance attestation. Before distribution, reconcile the **actual release** `Podfile.lock` and CocoaPods acknowledgments, Android `releaseRuntimeClasspath` and merged license/notice resources, and other separately shipped binaries against the catalog. For example, the installed `expo-image` package declares SDWebImage-family pods on iOS and Glide-family dependencies on Android that do not appear as npm package entries. Capture the exact versions and applicable license and attribution texts rather than guessing from a pod or Gradle version range. Also verify permission and required credits for bundled photography and field art. This change does not certify those assets, sign any binaries, or change App Store Connect/Play Console declarations.
