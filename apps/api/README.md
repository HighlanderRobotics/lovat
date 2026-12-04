# Lovat app API

Implements Jack's [rewrite specification](../../docs/rewrite/README.md) alongside
the existing Express service. The candidate runtime is Bun 1.4.4 / Elysia 1.4.32;
DEC-001 still requires a representative comparison before production adoption.
This service does not take over existing routes or Collection traffic.

The first slice implements challenge-bound sessions, bootstrap, own-session
management, and canonical preferences at `/v2/app`. It uses local JWT validation,
shared five-second authorization leases, persistent revocation fences, durable
revocation intents, transactional receipts/outbox, scoped revisions, and strong
ETags. See the [implementation status](../../docs/rewrite/implementation-status.json)
for the remaining specification operations. This is not a completed rollout.

Build prerequisites independently, then install and check this application:

```sh
npm --prefix packages/contracts ci
npm --prefix packages/contracts run build
npm --prefix packages/db ci
npm --prefix packages/db run build
cd apps/api
bun install --frozen-lockfile
bun run typecheck
bun test tests
```

For guarded integration tests, set `LOVAT_DB_TEST=1`, `DATABASE_URL` to a loopback
`lovat_test` database, and `REDIS_URL` to a disposable loopback Redis. Apply the
shared migrations explicitly with `npm --prefix packages/db run db:deploy`, then
run `bun run test:integration`. Tests use synthetic identities, real RSA signatures,
real HTTP, PostgreSQL transactions, and namespaced Redis keys. They send no
provider messages. Never use production data or URLs for these commands.

Windows qualification encountered Bun's incomplete Prisma package extraction.
The local workaround was `npm install --ignore-scripts --package-lock=false`
inside this application after building the shared packages. Bun remains the
runtime and `bun.lock` remains the installation authority; this is not evidence
that a clean Bun installation passed on Windows. Linux CI tests that separately.

Startup requires `DATABASE_URL`, `REDIS_URL`, `AUTH_ISSUER` (HTTPS, trailing slash),
`AUTH_CLIENT_IDS` (comma separated), `APP_ORIGINS` (exact browser origins),
`SESSION_BINDING_KEYS` (JSON object mapping key versions to random HMAC keys),
`SESSION_BINDING_KEY_VERSION`, `APP_REVISION_KEY`, and `APP_INITIAL_SEASON`.
HMAC keys require at least 256 random bits. Optional `HOST`, `PORT`, and
`APP_REDIS_NAMESPACE` control binding and isolation. Retain old binding-key
versions until their sessions expire or revoke them explicitly. Never commit
these values. Startup performs no schema migration or provider synchronization.

The process owns a four-connection pool, eight admitted requests, 1.5-second SQL
timeout, two-second HTTP deadline, bounded parsing/serialization, and coalesced
authorization hydration. Liveness is process-only. Readiness requires initialized
dependencies and revocation reconciliation. Shutdown drains requests and closes
connections within ten seconds. Logs contain only operation/request IDs, status,
duration and safe problem codes.

Initial legacy provisioning maps only the configured issuer's exact subject to
`User.id`, with `SCOUTING_LEAD → admin` and `ANALYST → member`. It preserves valid
stored source rules and never links by email. Later logins preserve local display
names. Before coexistence rollout, legacy membership changes need an authoritative
migration/invalidation integration; this slice does not silently synchronize two
independent role writers. Multi-workspace selection, shared-resource modules,
outbox delivery/retention, the full runtime benchmark, and native Auth0/secure
storage qualification remain release gates. Provider revocation is explicitly
`unsupported` until a verified adapter exists; Lovat binding revocation works
independently.
