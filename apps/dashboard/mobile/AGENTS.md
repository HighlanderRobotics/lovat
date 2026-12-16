# Native Dashboard

Use the Node version in .nvmrc. Run npm run check and npm run export from this directory before changing the native entry point, routes, or Expo configuration. Reuse the shared native controls and keep feature code in src/features. Preserve server-side access checks and existing API resource revisions when writing shared data.

Aim for 10–15 directly contained files per folder. Split by ownership when adding a 16th file; combine only code with a shared responsibility. Keep platform variants together.
