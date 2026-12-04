# Review decisions and implementation gates

The specification is concrete enough to split into implementation work. The items below identify where the static designs or current repository cannot establish a production fact. Defaults are proposed here so an agent does not invent a different answer in every feature. None authorizes adding undesigned pages.

| ID | Topic | Proposed default / known boundary | Gate and owner |
| --- | --- | --- | --- |
| DEC-001 | API runtime | Bun + Elysia; Bun/Hono and Node/Fastify are measured alternatives | Backend owner accepts representative correctness/compatibility/warm-and-cold benchmark before production |
| DEC-002 | Auth0 native session binding | Existing Auth0 identity/refresh with fresh nonce-bound registration and a Lovat installation binding; no embedded Google credential webview | Native/auth spike proves exact iOS/Android SDK claims, callback and secure storage; fallback documented before rollout |
| DEC-003 | API schema adapter | One portable runtime-schema source with generated DTOs/OpenAPI; no parallel Zod/TypeBox definitions | Backend/client owners select adapter after a real shared-contract slice |
| DEC-004 | Reference devices and load | Targets in requirements are budgets; no measured app/frame/cold-start numbers exist yet | Fix device/OS/build, dataset and expected peak concurrent load before performance acceptance |
| DEC-005 | Source selection — confirmed | Preserve legacy teamSourceRule/tournamentSourceRule `{mode,items}`; EXCLUDE-empty means all authorized, INCLUDE-empty means none. Saved picklists capture resolved IDs separately | Implement the [legacy compatibility](../architecture/legacy-compatibility.md) mapping and matrix tests; review presentation without reopening the confirmed semantics |
| DEC-006 | Picklist scoring | Tie-aware cohort percentile, 0–100 weighted mean, half-step 0–6 multipliers, incomplete teams unscored | Product/analytics owner reviews mathematical fixtures and impact on sparse teams before enabling rankings |
| DEC-007 | Season metrics/predictions | Fixed versioned descriptors; missing/unsupported model stays unavailable. Adjusted Lovat points need a reviewed formula | Analytics owner supplies season rules, adjustment formula, model calibration and provenance; no guessed 2027 rules |
| DEC-008 | Whiteboard context/accessibility | Add phase/title/save status inside existing editor; normalized vector model and accessible tool controls | Design/native review field orientation, non-drag alternatives and text planning fallback on devices |
| DEC-009 | Export action/result | Add primary Export and inline job progress/download to the existing granularity screen | Design review existing composition; no separate job-management page |
| DEC-010 | Member removal wording | Remove from current team, not delete another user's global account; self account deletion is separate | Product/design confirm copy and last-admin handling before destructive actions ship |
| DEC-011 | API key scope | Fixed read-only workspace public API scope; no app-session access and no recoverable secret | Public API owner verifies enforcement/legacy compatibility before enabling create; broader scopes need a design |
| DEC-012 | Offline private-data lease | Seven days, scoped to last validated user/workspace/source-policy revision; immediate lock when revocation is observed | Product/security owner accepts event-weekend availability tradeoff and any stricter deployment policy |
| DEC-013 | Deferred visible launchers | Keep Scouting and undesigned Strategy destinations capability-gated; do not route to legacy screens | Design/product choose release visibility treatment; new destinations require current frames |
| DEC-014 | Chart implementation | One lightweight shared abstraction; accessible summaries and touch selection; lazy-load heavy features | Client spike compares bundle cost, real-device performance and chart types already designed |
| DEC-015 | Contact/export retention | Defaults follow data-model policy; contact content restricted to support, exports expire in 24 hours | Operations confirms deletion jobs and support-delivery ownership before enabling |
| DEC-016 | Current mock coexistence | Preserve PR163 feature/store/route boundaries; mocks are explicit fixtures, not production fallback | Integration owner reconciles actual merged baseline before scaffolding `apps/dashboard-tauri` |
| DEC-017 | Unified Welcome and email flow | One provider chooser; Google/Apple approved native/system flows, email via Auth0-hosted sign-in/signup/recovery; replace native password mock | Product/design review updated composition; prove actual SDK and provider support before shipping |
| DEC-018 | Team registration authority | Email verification is necessary but not sufficient for arbitrary submitted contact. Preserve legacy approval requirements; trusted directory contact or authorized review, expiring claims, one writer | Confirm live fullRegistration policy, review/evidence process, compatibility and abuse tests before enabling real registration |
| DEC-019 | No-team continuation | Persist explicit skip, role/workspace null; account-level discovery/self-service and explicitly approved public-only projections. Reuse shared empty-state with Join a team; no workspace access | Review no-active-event Home and public-only capability contract before exposing analytical routes to no-team users |

## Confirmed product decisions

- Roles are **admin** and **member**, replacing Scouting Lead and Analyst. Admins have full access within their workspace; members have read-only or no access to shared features. Forms, Picklists and Match Strategy support member readers. The [permission matrix](../architecture/auth-and-permissions.md#roles-and-capability-policy), including narrowly scoped personal self-service and reader exports, is normative and is not an unresolved editor-role decision.
- Source selections retain the old repository’s rule objects and typed `items`. No nullable-array all-mode replacement is planned. EXCLUDE-empty includes all authorized eligible sources; INCLUDE-empty includes none. Authorization remains independent from both rules.
- Old implementation evidence informs the rewrite. Changes such as member write restrictions, stable creator attribution and private-only report flags are explicit migrations, not assumed existing parity.

## Deferred work remains deferred

Collection, `.lovat`/QR/nearby import/merge, MDEF, Analysis Studio, a new Sessions UI, undesigned onboarding recovery destinations, unbuilt Strategy tools, playoff bracket design and dedicated tablet/desktop compositions are later work. Session backend support, versioned fixed metrics and modular platform adapters are included only to support current mobile pages and a safe foundation.

Record a decision resolution in the relevant normative document and a short decision log entry with evidence. Do not leave two contradictory defaults in separate pages. A decision gate is not permission to fabricate statistics, benchmarks, provider contracts or unreviewed private-data access.
