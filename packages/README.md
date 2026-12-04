# Shared packages

- [`@lovat/db`](db): canonical Prisma schema, migration history, generated types, and PostgreSQL client. Server consumes it today; the separate Support backend will consume it when implemented.
- [`@lovat/contracts`](contracts): portable `/v2/app` request/response schemas and generated OpenAPI for the specification rewrite.
- [`@lovat/api-client`](api-client): generated typed HTTP methods, response validation, cancellation and conditional-request support.

Each package owns its lockfile. Applications consume the built package through a local `file:` dependency, without cross-app source imports or a root workspace.
