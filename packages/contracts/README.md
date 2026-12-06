# @lovat/contracts

Portable TypeBox wire schemas for the `/v2/app` rewrite. This package contains no
framework, ORM, environment reads, or application imports. `src/index.ts` owns
runtime request/response schemas, inferred DTOs and implemented operation metadata.
`npm run build` generates deterministic OpenAPI 3.1. The API validates both sides
of HTTP from these schemas; the independently built API client generates methods
from the same operation definitions.

Run `npm ci`, `npm run build`, `npm test`, and `npm run generate:check`.
`openapi.json` lists implemented operations only; it does not pretend that every
operation in the specification is available. `npm run spec:check` checks the
full specification inventory against the implementation status manifest.
