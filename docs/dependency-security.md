# Dependency security maintenance

The alpha dependency audit covers the tracked npm, Bun, and Tauri Rust lockfiles. Run the new Dependency audit workflow or execute `npm audit --package-lock-only --audit-level=low` in each npm package and `bun audit --audit-level=low` in each Bun package. RustSec is checked separately. Do not use `npm audit fix --force` on the Expo or Tauri projects: native package versions and related peer dependencies must be updated together.

## Temporary transitive overrides

- Both Expo apps constrain the SVG selector family together (`css-select` 7, `css-what` 8.1, `domutils` 4.1). The old selector families have no fixed releases in their original major ranges. Verify native and web SVG output when changing them.
- Keep the Expo CLI's WebSocket and certificate libraries patched even when they are only used for development. The unused ngrok tunnel dependency was removed because its published version requires an affected UUID 3 release.
- Collection's Jest glob/minimatch/HTML parser overrides and the website's test/build framework upgrades need to remain compatible with their test runners.
- Prisma 7.10.1 updates its own deepmerge dependency; the precise remaining overrides address advisories in its bundled CLI dependencies. Regenerate both the DB npm graph and worker Bun graph when changing Prisma.

Remove overrides when the direct upstream dependencies permit patched releases without them. Keep the mobile notices in sync with the actual exported bundles after changing the mobile lockfile.

## Rust

GTK3 dependencies still resolve GLib 0.18.5. The exact upstream fix is backported locally; see [vendor provenance and regression tests](../apps/dashboard/desktop/src-tauri/vendor/README.md). The audit workflow verifies the patched source and the lockfile path before acknowledging only that specific RustSec advisory.

Five maintenance-only RustSec notices remain for `chrono` (via serde_with/Tauri utilities), `proc-macro-error` (via GTK macros), and `zvariant`, `zbus_names`, and `zvariant_derive` (via Tauri single-instance/D-Bus). These records do not have a fixed version to select. Keep them visible and replace them through compatible upstream Tauri releases. They are not silently ignored.

Native CocoaPods, full Gradle graphs, running native binaries, and container OS packages need separate audits; npm and RustSec results do not cover them.
