# Shared packages

- [`@lovat/db`](db): canonical Prisma schema, migration history, generated types, and PostgreSQL client. Server consumes it today; the separate Support backend will consume it when implemented.

Each package owns its lockfile. Applications consume the built package through a local `file:` dependency, without cross-app source imports or a root workspace.

## Shared client packages

- `@lovat/games`: immutable annual game constants, wire enum ordinals and metric metadata.
- `@lovat/contracts`: portable endpoint schemas plus the version-compatible QR report codec (`/report-transfer`).
- `@lovat/forms`: shared question model, field validation and shift checks; no storage, network or UI dependencies.
- `@lovat/dashboard-core`: common Dashboard business rules.
- `@lovat/analysis`: scoring, metrics, prediction, training grading and picklist scoring.
- `@lovat/api-client`: generated typed transport. Native Dashboard currently uses contract operation types for workspace and contact; transport migration remains separate.

Client `npm ci` builds local shared dependencies via `npm run shared:build`. For desktop Docker builds use the repository root context, e.g. `docker build -f apps/dashboard/desktop/Dockerfile .`. A deployment previously configured with the desktop directory as its build root must select the repository root and this Dockerfile path.

The shared QR codec supports raw JSON links emitted by existing Collection builds and URL-encoded links. It rejects unrelated origins, incompatible chunk sets and incomplete or invalid reports. Private post-match answers remain on their separately authorized submission route.
