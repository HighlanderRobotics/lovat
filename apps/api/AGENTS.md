# App API

Implement `docs/rewrite` contracts under `/v2/app`. Keep the legacy server and
Collection unchanged. Bun/Elysia is the specification's candidate runtime;
production adoption still requires DEC-001 comparison evidence.

Use the pinned Bun version, `bun install --frozen-lockfile`, `bun run typecheck`,
and `bun test`. Build `packages/contracts` and `packages/db` first. Contracts are
portable TypeBox schemas consumed through built package exports.

HTTP routes only adapt requests to services. Policies and scoped repositories
own authorization and transactions. Never return a cached body, receipt or 304
before current authorization and a final authorization check. Tests must cover
two workspaces, member write denial, stale revisions and concurrent replay.

Live-provider/device qualification remains deferred by the user. Do not claim
it passed based on local injected transport tests.
