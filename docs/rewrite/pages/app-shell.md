# App shell, startup and session restoration

**Design evidence:** brand reference `5494:4987`; current Home `5494:9404`; Settings/dock `5494:9502`. The brand reference is not a full-screen phone layout. **Requirements:** SHELL-001–008. Shared behavior: [Dashboard architecture](../architecture/dashboard.md), [navigation](../design/layout-and-navigation.md), [motion](../design/motion-and-feedback.md).

## Startup flow

1. Paint the bundled Magnolia dark canvas and Lovat mark. The operating system splash and app layer must use matching background/logo geometry to avoid a white flash or a doubled logo.
2. Open/migrate local storage and restore the secure session handle. Read the last authorized workspace/event and page snapshot. Start network bootstrap when credentials are available.
3. Show cached authorized Home or the valid saved route as soon as usable. Optional media, history text, predictions and telemetry cannot block this transition.
4. Apply bootstrap user/capabilities/preferences and invalidate revoked scopes. Restore only a route whose resources and capabilities are still valid. An invalid saved detail route falls back to its nearest authorized parent.
5. If no session exists, show the current Welcome and proposed unified provider chooser from [login/onboarding](auth-and-onboarding.md). After successful session registration and bootstrap, route to the server-derived incomplete step or Home. A deliberate no-team choice reaches a limited no-team Home; never restore private workspace routes with null membership. Provider-native integration still must meet the [auth contract](../api/auth.md).

The splash has no artificial minimum duration. A slow local migration shows actual progress where measurable, otherwise a clear busy state and recovery path. It does not show invented percentage progress. A failed remote bootstrap keeps permissible cached content visible; a revoked session locks private content.

## Navigation and session behavior

Home, Scouting, Forms, Picklists and Strategy use the persistent bottom dock. Scouting now has designed Schedule, Scouters and Responses tabs. Account avatar enters Settings. Maintain separate root stacks or equivalent saved return context so switching tabs does not lose a form draft or a picklist's scroll position. Never restore an already dismissed destructive confirmation after restart.

Foreground resume revalidates authorization and visible data after a freshness threshold; it does not replay the splash. API `401` triggers one serialized provider refresh, then retries the original safe/idempotent operation. Revoked session errors bypass refresh loops. Deep links are parsed before navigation and cannot inject arbitrary web content into a privileged native window.

The shell consumes canonical `admin`/`member` roles and server-derived capabilities from bootstrap. Older Figma role names remain historical design references, not additional application roles. Members keep authorized read-only Scouting, Forms, Picklists and Match Strategy destinations. Workspace administration and other no-access destinations are not restored or exposed for a member; own profile, preferences, favorites, private flags, session controls and contact remain self-service under the [permission policy](../architecture/auth-and-permissions.md#roles-and-capability-policy).

When a refreshed policy changes an admin to a member, immediately cancel edit affordances and autosave subscriptions, invalidate stale capability-dependent projections, and block pending shared-resource commands. Restore the authorized reader variant or nearest readable parent without mounting a create/edit flow. If read access remains, isolate unsent admin drafts in an explicit permission-blocked state; do not silently discard them, replay them under the member role, or call them synced. If read access is lost, immediately lock and purge the affected private snapshot/draft under the offline policy and show the existing access-change notice; preserving an unsent draft cannot bypass revocation. A late response from an earlier navigation or session cannot re-enable editing. Current server policy is checked before receipt replay, so retaining an old idempotency key is not a bypass. Permission restoration later requires fresh validation and conflict review before an isolated draft can be submitted.

## API mapping

| Operation | Use |
| --- | --- |
| `auth.createChallenge`, `auth.registerSession` | Auth adapter's nonce-bound session registration; exact contracts are listed in the [auth API](../api/auth.md) |
| `auth.getBootstrap` | Current account/onboarding state, user/workspace, capability and preference summary; freshness/bootstrap only, not every page's complete data |
| Onboarding operations | Account-level name/team join, claim status and source intro; see [onboarding page](auth-and-onboarding.md) and [contracts](../api/onboarding.md) |
| Auth logout/revoke operations | End a session and invalidate local state; session-management UI is deferred |
| `preferences.get` | Canonical editable preference representation after bootstrap |

Session exit uses `auth.logout`; backend session controls are `auth.listSessions`, `auth.revokeSession` and `auth.revokeOtherSessions`. Use the exact operation IDs in the API index when generating clients. Shell is not a second business-logic endpoint aggregator.

## States, effects and acceptance

| Requirement | Behavior and verification |
| --- | --- |
| SHELL-001 | Cold start reaches useful cached content without waiting for the network; test airplane mode and a hung bootstrap. |
| SHELL-002 | Local database failure preserves drafts and gives Retry/recovery messaging; no automatic destructive reset. |
| SHELL-003 | Account switch cannot expose another user's name, cached reports, media, drafts or analytics identity. |
| SHELL-004 | Back and deep-link fallback work for team → match → report and Forms editing. |
| SHELL-005 | Dock identity/focus remains stable through navigation and rapid tab presses. |
| SHELL-006 | No double splash, white flash, fake OS status bar or required startup animation. |
| SHELL-007 | Text scaling, safe areas, keyboard and reduced motion pass real iOS/Android checks. |
| SHELL-008 | Initial route, app resume and screen-view analytics each emit once per defined lifecycle transition. |

Role acceptance extends SHELL-003–005: test a member opening each readable feature without mutation calls; a deep link to an admin-only destination; downgrade during an unsent form/picklist/board draft; process restart with stale admin capabilities; and a delayed old response. Verify private data that is no longer readable is locked, still-authorized data remains usable, and no blocked command is marked synced. Bootstrap source rules retain their `mode`/`items` semantics through startup and account switching; `INCLUDE` with an empty array must not fall back to all sources.

Use MOT-001–006, MOT-008 and MOT-017. Emit `app_started`, `app_ready`, `app_resumed`, `screen_viewed` and `session_restore_failed` through the central analytics wrapper with durations/codes, never credentials. Record cold/warm startup separately.
