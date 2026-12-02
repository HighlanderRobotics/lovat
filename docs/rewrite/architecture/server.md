# Server architecture and module boundaries

Status: proposed target for the mobile Dashboard rewrite. Only APIs supporting the approved page inventory and required shared infrastructure enter this scope. Collection, MDEF, and Analysis Studio implementation are excluded.

## Current system and proposed target

Current responsibilities are documented in [repository architecture](../../architecture.md): an Express API, a separate import worker, PostgreSQL, Redis, Auth0, and provider integrations. [The shared database package](../../../packages/README.md) owns Prisma schema/migrations/client. The existing [worker](../../../apps/worker/package.json) already uses Bun/Hono. These services remain independently deployable.

Add `apps/api` for Bun/Elysia app API traffic under `/v2/app`. Keep `apps/server` operating its existing routes while callers migrate. The new service reuses stable database access and identity infrastructure but exposes explicit, versioned DTOs rather than leaking legacy storage structure. The [runtime decision](../decisions/api-runtime.md) is conditional on real performance/compatibility results; business logic must not depend on Elysia request objects.

```mermaid
flowchart TD
    Client[Mobile Dashboard] --> API[App API]
    API --> Policy[Session and policy state]
    API --> Views[Authorized view cache]
    API --> DB[PostgreSQL]
    DB --> Outbox[Durable outbox]
    Outbox --> Worker[Worker jobs]
    Worker --> Views
    Worker --> Objects[Object storage]
    Worker --> Providers[External providers]
```

The graph shows responsibilities, not an assertion of atomic transactions across PostgreSQL and Redis. Outbox delivery and authorization fences address those boundaries explicitly.

## Module shape

Within each resource module, keep `routes.ts` (HTTP binding), `schema.ts` (contract adapters), `service.ts` (use cases), `policy.ts` (authorization), `repository.ts` (scoped persistence), and `projection.ts` (page DTOs). Small modules may combine files until separation improves clarity. Avoid a generic repository abstraction that hides tenant predicates or query plans.

Routes authenticate, validate, call a use case, and map its result to the contract. Services own transactions, revision changes, and outbox intent. Repositories accept an explicit `AuthorizationContext` containing principal, workspace, effective source grants, and authorization revision. Read repositories return bounded projections; they cannot accept arbitrary client SQL, table names, or sort expressions. Policies are pure where possible and shared by writes, reads, export jobs, and tests.

Shared packages have narrow boundaries:

| Package | Responsibility | Must not contain |
| --- | --- | --- |
| `packages/contracts` | Wire schemas, DTOs, enums, problem codes, generated OpenAPI. | Prisma rows, UI components, environment secrets. |
| `packages/api-client` | Generated transport, parsing, problem mapping, conditional requests. | Secure-storage or platform plugin implementations. |
| `packages/domain` | Pure scoring/presentation transforms needed by approved pages, scope normalization, deterministic reducers. | Network, filesystem, ORM, runtime-specific globals. |
| `packages/db` | Existing schema/migrations/generated persistence types/client. | User-facing API policy or client imports. |

Do not split every small helper into another package. Reuse must pay for its version/build cost. Each package builds independently and is consumed as a built `file:` dependency, following the repository's current organization. Keep Bun-specific server helpers inside `apps/api`; platform adapters belong to the client or worker that uses them.

## Request and job execution

A request receives a generated request ID, bounded parsing/deadline, JWT/session verification, policy context, schema validation, and one route service. Authorization occurs before any private cache lookup. Cached reads use a normalized scope key and current dependency revision. Read misses issue bounded, indexed queries and build a DTO once. Expensive aggregation, CSV generation, media processing, history generation, and provider refreshes become jobs or materialized reads. No page load synchronously waits on TBA, Statbotics, or an AI provider.

A write performs authorization, concurrency checks, mutation, revision increment, idempotency receipt, and audit/outbox writes in one PostgreSQL transaction. External requests run afterward. Response success means durable data acceptance; response metadata and cache barriers make freshness guarantees explicit. PostgreSQL failure cannot be converted into a successful optimistic server acknowledgement.

The worker claims jobs with bounded concurrency and leases, retries transient failures with jitter, and dead-letters exhausted work with safe diagnostic metadata. Handlers are idempotent by business key and job ID; delivery is at least once, not magically exactly once. An outbox row records aggregate, revision, event type, payload version, creation time, attempt count, and delivery status. Publish versioned invalidation events; do not use global Redis flushes. The current [namespaced KV wrapper](../../../apps/server/src/lib/namespacedKv.ts) provides relevant existing namespace discipline.

Outbox notification may use a queue or database notification as a wake-up hint, but PostgreSQL remains the durable truth. A crash between commit and enqueue is repaired by reconciliation. Competition mode may use bounded polling; idle mode should use explicit scheduling/wake-up plus reconciliation at startup instead of permanent polling that prevents sleeping. Queue choice does not change domain contracts.

## Deployment and operations

Deploy API and worker independently with fixed resource limits, region near PostgreSQL/Redis, and explicitly sized pools. Sum pool limits across replicas and jobs against database capacity. Keep one pool per service instance, no per-request clients. Use cancellation and bounded statement/lock timeouts; trace pool wait separately from query execution. Queries and migrations must be exercised against PostgreSQL, not an in-memory substitute.

Infrastructure endpoints such as `/health/live` and `/health/ready` sit outside the app contract and expose no sensitive configuration. Liveness checks process health only. Readiness verifies essential initialization and can mark the service unready when authorization cannot safely function. During shutdown stop new requests, drain a bounded set, stop taking jobs, flush telemetry within a deadline, and close pools. Do not cancel a committed job without leaving a recoverable lease/status.

Service-to-service requests use `Authorization: Bearer <short-lived service token>` with a distinct issuer/audience, allowlisted subject, and narrow operation scopes; they cannot impersonate an interactive session. Keep internal routes off the public app router. A caller-name header is observability metadata, never authentication. Provider secrets and Auth0 Management API credentials are server-only, scoped, rotated, and excluded from client bundles.

Structured logs contain operation ID, request ID, coarse principal/workspace identifiers, duration, dependency timings, status, and safe problem code. Never log notes, form answers, strategy, raw request bodies, credentials, or complete query URLs carrying private filters. Product analytics is asynchronous and noncritical; failure cannot fail a user transaction. The central [analytics specification](../quality/analytics.md) owns PostHog events and redaction.

## Acceptance gates

Implement one real page slice through contracts, authorization, persistence, cache, UI, and telemetry before copying the pattern to every module. Required gates include two-workspace isolation, durable-write/outbox crash recovery, no SQL on coherent warm cache hits, bounded cold misses, clean shutdown, and load tests with real JWT verification and database plans. Unit tests validate deterministic policy/domain logic; integration tests validate real transactions and Redis behavior; end-to-end tests validate user flows. Documentation alone is not evidence these runtime gates have passed.
