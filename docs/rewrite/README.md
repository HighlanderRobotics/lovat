# Lovat Server and Dashboard Rewrite

**Status:** implementation specification, draft 3, current mobile design reconciliation (2026-12-03). **Scope:** current mobile Dashboard designs and the API needed to support them. **Source snapshot:** Figma Rewrite inventory and new Strategy/Scouting frames reviewed 2026-12-03; repository baseline `e4c51be205d0c307df366ec0bbc98f406f3d17cc`.

This specification turns the current Lovat 2027 mobile designs into implementable behavior, data contracts, and acceptance criteria. The target Dashboard uses Svelte 5, TypeScript, Magnolia UI v2, and Tauri 2. The proposed application API uses Bun, Elysia, PostgreSQL, and Redis at `https://api.lovat.app/v2/app`. The runtime choice is subject to the representative workload gate in the [runtime decision](decisions/api-runtime.md).

The work described here is a new integration milestone. It does not claim that the current interactive mock is connected to production, that the new API exists, or that the performance targets have been achieved. This branch changes documentation only. The confirmed permission model uses **admin** and **member**: admins manage workspace resources, while members have read-only or no access to shared features. Saved source preferences preserve the existing repository’s `{mode,items}` rules.

## Read this in order

| Document | What it decides |
| --- | --- |
| [Requirements](requirements.md) | Goals, scope, measurable behavior, requirement identifiers |
| [Design and page index](scope-and-design-index.md) | Authoritative Figma frames, current versus legacy designs, deferred destinations |
| [Repository organization](architecture/repository.md) | App/package boundaries, ownership, independently buildable units |
| [Dashboard architecture](architecture/dashboard.md) | Routing, state, platform adapters, local persistence, rendering |
| [Server architecture](architecture/server.md) | Modules, request execution, workers, deployment boundaries |
| [Data model](architecture/data-model.md) | Identity, tenancy, entities, revisions, derived data |
| [Legacy compatibility](architecture/legacy-compatibility.md) | Existing-code evidence, preserved source-rule semantics, explicit differences, role/identity migration |
| [Authentication and permissions](architecture/auth-and-permissions.md) | Auth0, sessions, role checks, source authorization |
| [Offline and synchronization](architecture/offline-and-sync.md) | Durable drafts, outbox, reconnect, conflicts and account isolation |
| [Source adapters and jobs](architecture/integrations.md) | Provider provenance, fixed season metrics, refresh and background work |
| [Caching and performance](architecture/caching-and-performance.md) | ETags, latency budgets, invalidation, measurement |
| [Magnolia](design/magnolia.md) | Tokens, components, reusable application patterns |
| [Navigation and layout](design/layout-and-navigation.md) | Route hierarchy, mobile geometry, Back and keyboard behavior |
| [Motion and effects](design/motion-and-feedback.md) | Splash, transitions, tactile feedback, charts and loading |
| [Accessibility](design/accessibility.md) | Touch, keyboard, assistive technology, reduced motion |
| [API index](api/README.md) | Every operation, grouped by resource and mapped to pages |
| [Testing](quality/testing.md) | Coverage obligations, fixtures, device and performance gates |
| [Analytics and observability](quality/analytics.md) | PostHog events, identity, privacy, operational telemetry |
| [Delivery and rollout](delivery/implementation-and-rollout.md) | Incremental delivery, compatibility, cutover and rollback |
| [Open decisions](decisions/open-questions.md) | Bounded unresolved product/design decisions and implementation gates |

## Page specifications

| Area | Detailed page document | Primary API contracts |
| --- | --- | --- |
| Startup, navigation, session restoration | [App shell](pages/app-shell.md) | [Auth](api/auth.md) |
| Welcome, authentication, name, team join/registration, verification and source introduction | [Login and onboarding](pages/auth-and-onboarding.md) | [Auth](api/auth.md), [onboarding](api/onboarding.md), [profile/preferences](api/settings-and-administration.md) |
| Home, schedule, rankings, alliances | [Home and events](pages/home-and-events.md) | [Events](api/events.md) |
| Team overview, metrics, breakdowns, notes, forms, matches | [Team Lookup](pages/team-lookup.md) | [Team](api/team.md) |
| Match preview/results and individual scouting reports | [Matches and reports](pages/matches-and-reports.md) | [Matches and reports](api/matches-and-reports.md) |
| Scouting Schedule, Scouters, Responses, shared shift editor | [Scouting](pages/scouting.md) | [Scouting](api/scouting.md), [reports](api/matches-and-reports.md) |
| Form definitions, assignments, shifts, responses and settings | [Forms](pages/forms.md) | [Forms](api/forms.md) |
| Settings, sources, members, API keys, export, contact | [Settings and administration](pages/settings-and-administration.md) | [Settings and administration](api/settings-and-administration.md), [media and jobs](api/media-and-jobs.md) |
| Picklist library, weights, manual ranking and team contributions | [Picklists](pages/picklists.md) | [Picklists](api/picklists.md) |
| Match strategy, saved plans, phase boards, notes, predictor, alliance viewer and predicted rankings | [Strategy](pages/strategy.md) | [Strategy](api/strategy.md) |

## Interpretation and authority

**Must** is a release requirement. **Should** is the default unless a documented accessibility, platform, or performance reason requires a change. **Proposed detail** identifies a necessary behavior that a static Figma frame cannot establish; it is a concrete default for review, not a claim that the design already shows it. **Deferred** means outside this implementation phase.

Use this precedence: explicit scope in this document; canonical resource contract and shared architecture; page behavior; current Figma visual intent; legacy references. If a page and API disagree, correct the specification before coding. Never resolve a conflict by silently changing a data meaning or tenant boundary. Figma sample values are illustrative and must not become production truth. The confirmed admin/member policy supersedes older Scouting Lead/Analyst labels and any editor controls shown in a member context. Preserve source frame identities; reuse their layouts with permitted controls. Consult the [legacy compatibility guide](architecture/legacy-compatibility.md) before changing existing contracts or behavior, and document an intentional difference instead of assuming a rewrite starts from a blank slate.

The [design index](scope-and-design-index.md) is the page allowlist. Collection, MDEF, Analysis Studio, newly invented screens, and dedicated tablet/desktop compositions are excluded. Server foundations supporting the designed screens are included even where there is no separate settings screen for that capability, such as session revocation. Existing authenticated app functionality may remain behind compatibility boundaries during rollout.

## Sources and related work

- [Lovat 2027 Rewrite Figma page](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5494-3314): frame identities and visible interaction states, read for this draft.
- [Current repository baseline](https://github.com/HighlanderRobotics/lovat/tree/e4c51be205d0c307df366ec0bbc98f406f3d17cc): existing applications, Prisma model and repository rules.
- [Dashboard rewrite draft PR 163](https://github.com/HighlanderRobotics/lovat/pull/163) and its [feature structure guide](https://github.com/HighlanderRobotics/lovat/blob/theodoreei/dashboard-tauri-svelte/apps/dashboard-tauri/FEATURE_STRUCTURE.md): existing Svelte/Tauri implementation direction; this work is not yet on the baseline main branch.
- [Magnolia UI v2](https://github.com/HighlanderRobotics/magnolia-ui/blob/main/docs/magnolia-v2.md): component and token source, independent release boundary.
- [LVT-243](https://linear.app/highlander-robotics/issue/LVT-243): broader API/backend rewrite context.
- [LVT-398](https://linear.app/highlander-robotics/issue/LVT-398): current frontend mock milestone. This specification does not expand its existing implementation scope or declare it complete.

No production credentials, private scouting data, copied personal Figma identities, or live database snapshots belong in the specification fixtures.
