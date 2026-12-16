# Repository and module organization

## Keep one product repository and independent builds

Use the existing `HighlanderRobotics/lovat` repository. Keep Magnolia in its existing independent repository/package because it serves multiple products and platforms. Lovat consumes a pinned Magnolia release; Lovat-specific match cards, team summaries and workflow patterns remain in Lovat. Do not create a root JavaScript workspace or cross-app source imports. Each application and package keeps its own manifest, lockfile, build, test and release boundary, following the [root repository instructions](../../../AGENTS.md).

The current baseline has the Flutter Dashboard and Express server. The Svelte/Tauri Dashboard lives in [draft PR 163](https://github.com/HighlanderRobotics/lovat/pull/163), not this branch's baseline. The tree below is the **target**, not a claim that these files already exist. The integration branch must reconcile that PR before creating duplicate scaffolding.

```text
apps/
  dashboard/                    existing Flutter client during migration
  dashboard-tauri/
    src/routes/                 SvelteKit shell/URL entry points
    src/lib/app/                route registry, session, action dispatcher
    src/lib/features/
      auth/ onboarding/ home/ events/ team-lookup/ matches/ reports/
      scouting/ scouters/
      forms/ questions/ assignments/ shifts/
      settings/ members/ api-keys/ exports/
      picklists/ strategy/ whiteboard/
    src/lib/shared/
      ui/ motion/ loading/ charts/ accessibility/
    src/lib/data/
      repositories/ cache/ local/ outbox/ migrations/
    src/lib/platform/           narrow web/native adapters
    src/lib/telemetry/          typed event wrapper, performance spans
    src/lib/design/             reference adapters and QA only
    src-tauri/                  capabilities and native integration
    tests/                      contract, component and journey tests
  api/
    src/app.ts                  composition without starting a listener
    src/main.ts                 environment, startup and shutdown
    src/platform/               config, auth, database, cache, telemetry
    src/modules/
      auth/ onboarding/ preferences/ workspaces/ members/ api-keys/
      events/ team/ matches/ reports/ scouting/ forms/
      picklists/ strategy/ media/ exports/ contact/
    tests/                      HTTP, integration and load fixtures
  server/                       current server; compatibility during cutover
  worker/                       upstream ingestion and background jobs
  collection/                   unchanged by this phase
  website/ learn/               existing applications
packages/
  db/                           existing Prisma schema and migrations
  contracts/                    portable DTO schemas and OpenAPI inputs
  domain/                       deterministic pure domain functions
  api-client/                   generated typed transport plus adapters
docs/rewrite/                   this specification
```

## Package responsibilities

| Package | Contains | Must not contain |
| --- | --- | --- |
| `@lovat/contracts` | Request/response schemas, resource IDs, enums, error codes, API operation metadata; schema-to-type generation | Prisma types, SQL, runtime environment reads, Elysia plugin instances, UI components |
| `@lovat/domain` | Picklist normalization, units/format semantics, versioned form validation, shared assignment/shift validation, field coordinates, deterministic ordering and scope canonicalization | Network calls, filesystem, database clients, Svelte state, analytics, user-supplied code evaluation |
| `@lovat/api-client` | Generated methods, typed errors, transport injection, conditional requests, cancellation and retry primitives | Tokens in source, global mutable user state, native-only imports, UI notices |
| `@lovat/db` | Prisma schema/client, migrations and database access types for server-side use | Browser entry point or client DTO authority |
| Magnolia packages | Design tokens, accessible controls, generic behavior | Competition rules, Lovat sessions, private APIs |

Prefer an existing portable utility over a new package. Add `domain` and `api-client` only when there are actual multiple consumers. Export built artifacts through package export maps. Until independent publishing is useful, consume local built packages using the repository's explicit `file:` package pattern; build prerequisites in CI. Do not reach into another package's `src` directory.

The contract package owns one runtime schema representation. Choose the Elysia-compatible schema adapter during the first vertical slice, and prove it can generate OpenAPI and execute in both Bun and the browser. Do not maintain hand-written Zod and TypeBox copies. The API client must not require the whole server's inferred application type to compile the client.

## Feature module shape

A Dashboard feature normally contains `model.ts`, `repository.ts`, `store.svelte.ts`, `actions.ts`, `pages/`, `components/`, and tests where needed. Small features need not create empty files for the shape. A repository handles IO; a store owns feature state; actions coordinate navigation/submission; a page renders state. Feature imports go through explicit public entry points. Shared components cannot import feature stores.

An API resource module normally contains `routes.ts`, `schema.ts` or contract imports, `service.ts`, `repository.ts`, `policy.ts`, `cache.ts`, and tests. Routes parse HTTP, call an application service and map the result. Authorization and transactions must not be scattered through individual handlers. A module may call another module's application interface; it must not query another module's private tables casually.

## Agent-friendly ownership and change process

Every implementation task names its page requirement IDs, operation IDs, owned files, dependencies, fixtures and checks. Assign one writer to each resource contract at a time. A contract change includes the producer, generated client, mock fixture and affected test update in the same reviewable change. Agent-generated code still receives contract, security and visual review.

Keep `README` entry points short and link to this specification. Place local instructions beside the app/package they govern. Avoid generated documentation that duplicates the normative contract with slightly different fields. Schema generation must be deterministic and CI must fail on uncommitted generated changes.

The [existing feature guide](https://github.com/HighlanderRobotics/lovat/blob/theodoreei/dashboard-tauri-svelte/apps/dashboard-tauri/FEATURE_STRUCTURE.md) already separates feature stores, typed actions, routes and Figma compatibility adapters. Preserve that direction. Migrate one reference-rendered view to a native Svelte component at a time; never make source node IDs permanent application identities.

Scouting and Forms use shared feature components for the six-slot coverage grid, shift editor and scouter picker with typed resource-specific adapters; persistence/permissions remain separate modules. Strategy uses shared team selection, metric registry, forecast query state and MatchPrediction projection across scheduled and hypothetical tools. Do not fork a separate prediction service or duplicate route/auth/session stores to make new screens independently buildable.
