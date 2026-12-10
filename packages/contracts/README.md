# @lovat/contracts

Portable TypeBox wire schemas for the `/v2/app` rewrite. This package contains no
framework, ORM, environment reads, or application imports. `src/index.ts` is
the public entry point. `src/schemas/` contains reusable wire models by domain.
Domain schemas are also available through subpath exports such as
`@lovat/contracts/events` and `@lovat/contracts/reports`.
`src/operations/` declares paths, bodies, responses and HTTP details by domain.
Update the operation metadata when adding request headers, query parameters or
conditional reads so OpenAPI follows the contract.
`npm run build` generates deterministic OpenAPI 3.1. The API validates both sides
of HTTP from these schemas; the independently built API client generates methods
from the same operation definitions.

Run `npm ci`, `npm run build`, `npm test`, and `npm run generate:check`.
`openapi.json` lists implemented operations only; it does not pretend that every
operation in the specification is available. `npm run spec:check` checks the
full specification inventory against the implementation status manifest.
