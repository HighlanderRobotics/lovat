# Dashboard architecture

## Platform stack

| Target | UI/runtime | Persistence and integration | This phase |
| --- | --- | --- | --- |
| iOS phone | Svelte 5 + TypeScript, Magnolia v2, bundled assets in Tauri 2 | Native SQLite, secure credential storage, system authentication and share/file adapters | Primary implementation and device acceptance |
| Android phone | Same application and contracts in Tauri 2 | Same interfaces backed by Android capabilities | Primary implementation and device acceptance |
| Tablet | Same application and native adapters | Same local data model | Mobile composition must remain usable; dedicated layouts deferred |
| Browser | Static SvelteKit/Vite client | IndexedDB adapter for cache/drafts; HTTP client | Functional compatibility and smoke tests; no separately designed web layout |
| Desktop | Same Svelte app hosted by Tauri 2 | SQLite plus desktop platform adapters | Architecture/build feasibility; dedicated desktop composition deferred |
| Server | Bun + Elysia + TypeScript | PostgreSQL, Redis, background workers | Application API for current mobile pages |

Tauri hosts the UI in a system webview and exposes native capabilities through explicit interfaces. It is not a new UI language. Keep almost all screen logic in TypeScript; Rust and platform-specific code implement genuinely native operations. SvelteKit can produce a client-rendered static application; do not introduce a SvelteKit server simply to serve the installed app. [Tauri capabilities](https://v2.tauri.app/security/capabilities/), [SvelteKit page options](https://svelte.dev/docs/kit/page-options)

The browser does not require Wi-Fi specifically: any internet connection can reach the API, and a loaded/cached application can retain some offline functionality. Installed native assets do not depend on a web deployment being reachable. Browser storage eviction, background suspension and authentication behavior differ from native; the adapter must expose actual capability rather than promise parity it cannot provide.

## State ownership

Use four explicit state layers:

1. **Session context:** authenticated user, active workspace, capabilities, selected current event and source preferences. It contains references and selection, not every page's data.
2. **Server snapshots:** resource/query cache keyed by identity, workspace, canonical scope and contract version. Retain server ETag, freshness and provenance.
3. **Local drafts/outbox:** durable unsent edits, base revision and operation identity, isolated per user/workspace. These are not server truth.
4. **Ephemeral UI state:** open menu, focused control, drag pointer, expanded row, scroll position. Do not persist transient overlays as domain records.

Views receive a discriminated state such as `loading`, `ready`, `empty`, `partial`, `error` or `denied`, plus independent `freshness` and `saveState`. `ready + stale + offline` is valid. Do not replace this with one ambiguous `isLoading` flag or infer emptiness from an absent response body.

The feature repository first returns authorized local snapshots, then revalidates when allowed. A newer response must not overwrite a newer local edit or a later route request. Use cancellation and a request-generation guard; cancellation is an optimization, not the correctness mechanism. Deduplicate identical inflight queries.

## Routing and deep links

Use named route records with parent, tab owner, resource parameters, canonical URL and restoration policy. Browser paths are stable; native deep links resolve through the same parser. Normalize and validate event/team/report IDs before loading. Keep all Figma route aliases in the reference adapter only.

On navigation, retain the originating page's scope and scroll position. Team-to-match-to-report Back restores the same selected team, event and filter. Tab changes within a resource replace the appropriate history state; entering another resource pushes. Modal state must dismiss before leaving its owning page. Android Back, app header Back, browser Back and deep-link fallback share the same routing rules.

The persistent bottom dock remains mounted for top-level pages. It is not re-created and animated on every navigation. Detail pages follow the current designs' header/dock treatment. Unsupported/deferred destinations are capability-gated before activation; a visible static launcher must not navigate into an invented screen.

## Platform interfaces

Define narrow interfaces: `LocalStore`, `SecureCredentials`, `AuthProvider`, `Connectivity`, `FileShare`, `ExternalLink`, `Haptics`, `AppLifecycle` and `Analytics`. Inject adapters at application startup. Web builds must not import Tauri native modules eagerly. Native command permissions are allowlisted to the app's own origin and needed paths; do not enable arbitrary filesystem, shell or SQL capabilities for remote content.

SQLite is the native baseline. The official SQL plugin provides SQLite bindings; repository queries must be parameterized. Use a small native transaction command when an operation needs a guaranteed multi-statement transaction rather than assuming several independently pooled guest calls are atomic. Browser IndexedDB implements the same repository semantics, not the same SQL strings. [Tauri SQL plugin](https://v2.tauri.app/plugin/sql/), [SQL API](https://v2.tauri.app/reference/javascript/sql/)

A single serialized local write queue avoids conflicting transactions. Migrations run before opening feature stores; failed migrations preserve the old file and present a recoverable startup error. Migration fixtures include upgrading from at least the previous supported release and interruption during migration. Never respond to a migration error by deleting unsynced drafts automatically.

## Rendering and data-heavy pages

Use semantic DOM/Svelte components for UI. Render charts through one shared chart abstraction with typed series, units, sample counts, accessibility descriptions and touch selection. Choose the chart implementation after a bundle-size and mobile-performance spike; do not make each feature choose a separate library. Avoid loading an entire visualization suite for a single trend line.

Virtualize only lists large enough to need it, preserving accessible order, stable keys and scroll restoration. Use page/cursor loading for remote lists; do not request every raw report to build a summary. Decode media off the critical route path, serve appropriately sized thumbnails, and reserve image geometry to prevent layout shifts.

Picklist score calculation and cached aggregate display use shared pure functions where the complete input scope is available locally. If only a server summary is cached, show that summary with freshness metadata; do not imply a local recomputation from incomplete inputs. Official OPR/EPA and unavailable historical data cannot be fabricated offline.

## Startup and recovery

Start by painting bundled theme/background, opening local storage, restoring a session handle and loading the last authorized scope in parallel where safe. Secure credentials are read by the platform adapter. The UI can display cached authorized content while network bootstrap verifies current access within the offline policy. Do not wait for analytics, robot images or optional predictions before revealing the shell.

Distinguish first launch with no session, local migration failure, revoked session, unavailable API and a slow data section. Startup failure has a retry action and diagnostic request/reference ID without exposing secrets. A remote logout locks the session immediately when observed; a device that remains offline cannot receive instantaneous revocation, as stated in [offline policy](offline-and-sync.md).

## Modularity requirements

Every feature can run against an in-memory fixture repository in tests and the real API/local repository in production without changing its UI. Fixtures must obey the same schemas as responses. Mock mode is explicit and visibly isolated from production; never fall back to plausible demo scores after a real API failure. Keep season-specific labels and field assets in a versioned season descriptor. This is fixed application configuration, not MDEF or a user programming feature.

## Onboarding coordinator

Use the typed account-state router described in [login/onboarding](../pages/auth-and-onboarding.md). Keep provider callbacks and secure credentials outside UI components, own an injected OnboardingRepository and one account/session store, and derive transition from fresh bootstrap rather than stored screen index. Account-level onboarding remains online-only; no membership mutation is queued. A no-team session uses null workspace/role and no workspace cache; do not restore previous account or team data. Mount the dashboard dock only after initial setup is complete; resume later through the existing team finder.
