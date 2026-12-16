# API runtime decision

Status: recommended baseline; production adoption is gated by the representative benchmark and compatibility spike below. This document proposes a new `apps/api`; it does not change the running service or upgrade dependencies.

## Decision and evidence

Use **TypeScript on Bun with Elysia** for the new app API, with PostgreSQL through the existing `@lovat/db` package and Redis for authorized response materializations and session/policy state. Keep the domain and contract packages independent of the HTTP framework. This offers a small HTTP layer, shared TypeScript contracts, and a route model that agents can implement consistently. It does not establish a measured speed advantage for Lovat yet.

The current server uses Node/Express ([manifest](../../../apps/server/package.json)); the worker already uses Bun/Hono ([manifest](../../../apps/worker/package.json)); database access uses Prisma with the PostgreSQL driver adapter ([manifest](../../../packages/db/package.json)). These are observed repository facts. Elysia is a proposed addition. Retaining Prisma initially isolates the framework decision from an unnecessary simultaneous ORM migration.

| Candidate | Why it fits | Warm request considerations | Startup considerations | Decision |
| --- | --- | --- | --- | --- |
| Bun + Elysia | Typed route schemas and response contracts; compact service composition. | Compiles route-specific handlers; benchmark actual auth, serialization, and database work. | Lazy route compilation shifts some cost to first use; precompile trades startup work for steadier first requests. | Recommended baseline. |
| Bun + Hono | Already familiar from the worker; portable Web Request/Response model. | Minimal router with explicit validation and response-contract integration. | Hono offers presets for initialization constraints; test the normal Bun preset first. | First fallback if Elysia compatibility or complexity disappoints. |
| Node + Fastify | Mature Node ecosystem, encapsulated plugins, schema validation and serialization. | Strong candidate when Prisma/observability compatibility dominates; no assumed performance deficit without measurement. | Plugin/schema compilation adds boot work; standalone compilation is available where justified. | Conservative Node fallback. |
| Node + Express | Existing service knowledge and compatibility. | Existing per-request Auth0/database work is a larger identified cost than routing alone. | Boot cost depends on imports and initialization; no universal cold-start claim. | Maintain legacy service during migration. |

Primary references: [Elysia handler compilation](https://elysiajs.com/internal/jit-compiler), [Elysia configuration](https://elysiajs.com/patterns/configuration), [Hono presets](https://hono.dev/docs/api/presets), [Fastify validation/serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/), [Fastify serverless guidance](https://fastify.dev/docs/latest/Guides/Serverless/). These explain mechanisms, not this application's benchmark results. Published tiny JSON or plaintext requests cannot predict authenticated p90 with real tenancy, Prisma, Redis, and network distance.

## Cold start is four separate measurements

Measure process boot to listening, first protected route after boot, idle database/Redis reconnect, and platform wake-to-response separately. Report their full distributions and failure rates. A fast JavaScript startup cannot cancel container scheduling, TLS, an idle database waking, or an authentication-provider request.

For a long-lived API, start with selected hot-route precompilation, a small import graph, and production dependencies installed at build time. Avoid provider synchronization, schema migrations, a global cache rebuild, or dependency installation in API startup. Migrations run as an explicit release job. Readiness confirms the process can serve safely; liveness does not query databases on every probe.

[Bun executable compilation](https://bun.com/docs/compiler) is an optional deployment experiment, not a requirement. Compare ordinary production execution, bundled JavaScript, and a compiled artifact using actual image size, memory, deployment time, and first-request measurements. Pin Bun and all packages. Exercise Node compatibility through the real Prisma adapter, JWT library, Redis client, telemetry exporters, shutdown hooks, and tests; [Bun's compatibility documentation](https://bun.com/docs/runtime/nodejs-compat) is not a substitute for that suite.

Railway's documented [serverless behavior](https://docs.railway.com/deployments/serverless) includes inactivity detection and wake behavior. Open pools, periodic work, and telemetry can affect whether a service sleeps. Keep competition-facing API capacity available during events if required by the latency objective; evaluate sleeping outside active use as a separate cost decision. Do not quietly run constant database polling to make a headline cold-start number disappear.

## Benchmark and adoption gate

Build a small vertical slice in each serious contender using identical DTOs, authorization policy, database queries, response bytes, and fixtures. Include bootstrap, an authorized cached team overview, a cold overview query, a paginated report list, and an idempotent preference/picklist update. Use identical machine limits and region; record exact versions, deployment configuration, dataset cardinalities, query plans, pool settings, and cache state.

Run 1, 10, 50, 100, and 250 concurrent-client/load steps, stopping before harmful saturation. Use an open-loop generator to expose queuing, include a realistic mixed workload, and repeat runs. Publish p50/p90/p95/p99, throughput, errors, CPU, RSS, event-loop delay, SQL count, Redis operations, pool wait, and cold-start distributions. Do not declare one framework faster from a single run or from a throughput average that hides the tail. The provisional warm interactive target is **p90 below 50 ms inside the API region**, with client-perceived latency measured separately.

Adopt Elysia when the slice meets the correctness gates and the agreed load target with operational headroom. Prefer Hono if performance is similar and its existing familiarity materially reduces maintenance. Prefer Fastify/Node if Bun compatibility or production observability is inadequate. The domain code and generated client should survive that choice unchanged. Record the benchmark in a follow-up decision before production cutover; this draft does not fabricate results.
