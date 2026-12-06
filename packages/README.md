# Shared packages

- [`@lovat/contracts`](contracts): `/v2/app` wire schemas, operation metadata and OpenAPI generation.
- [`@lovat/api-client`](api-client): generated TypeScript client and configurable transport for `/v2/app`.
- [`@lovat/api`](api): compatibility schemas, client helpers and OpenAPI for older API surfaces.
- [`@lovat/games`](games): pure, versioned rules, report codecs, metric definitions, aggregation and prediction.
- [`@lovat/db`](db): canonical Prisma schema, migration history, generated types, and PostgreSQL client. Server consumes it today; the separate Support backend will consume it when implemented.

Each package owns its lockfile. Applications consume the built package through a local `file:` dependency (or Bun `link:` in the replacement API), without cross-app source imports or a root workspace.

Run `node scripts/check-api-dependencies.mjs` from the repository root after installing Contracts dependencies. The check enforces the API-side package boundaries and records the temporary consumers of `@lovat/api`.
