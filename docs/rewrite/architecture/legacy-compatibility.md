# Legacy repository compatibility and intentional changes

Status: normative rewrite requirements supported by an inspected legacy baseline. This document specifies adapters, migration checks, and deliberate behavior changes; it does not change the current database, Flutter client, or Express server.

The rewrite should reuse established data meanings and invariants where they remain useful. The existing repository is implementation evidence, not authority to override the new admin/member policy or silently carry forward a permission gap. The references below are pinned to commit [`e4c51be205d0c307df366ec0bbc98f406f3d17cc`](https://github.com/HighlanderRobotics/lovat/tree/e4c51be205d0c307df366ec0bbc98f406f3d17cc), the main baseline inspected for this specification. Recheck touched behavior against the then-current code before implementing a migration.

## Verified existing code

| Existing evidence | Observed behavior | Rewrite requirement |
| --- | --- | --- |
| [Shared Prisma schema](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/packages/db/prisma/schema.prisma) | `User.role` defaults to `ANALYST`; roles are `ANALYST`/`SCOUTING_LEAD`. Both source-rule JSON columns default to `{mode: "EXCLUDE", items: []}`. `RegisteredTeam.number` and public `Team.number` refer to distinct responsibilities. | Map roles at the v2 boundary; preserve valid source-rule objects and the distinction between competition team and private workspace. A public team association is not membership authorization. |
| [Flutter user profile model](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/dashboard/lib/reusable/models/user_profile.dart) | The old client displays Analyst / Scouting Lead and parses the uppercase legacy enum values. | V2 product copy becomes Member / Admin, and v2 role values become `member` / `admin`. Keep the old wire values available to remaining legacy callers through explicit adapters until their migration is complete. |
| [Source-rule parser and converters](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/analysis/dataSourceRule.ts) | Rules have an `INCLUDE` or `EXCLUDE` mode and a typed item array. Empty include becomes an empty database `in` filter; empty exclude adds no selection filter. Stored invalid rules throw rather than opening access. | Preserve both empty-array meanings and fail-closed parsing. Apply the selection within an independently authorized universe; an unrestricted preference is not unrestricted authorization. |
| [Report source filter](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/analysis/scoutReportSourceFilter.ts) | Numeric team rules filter `scouter.sourceTeamNumber`; string tournament rules filter `teamMatchData.tournamentKey`; training reports are excluded. | Team-source selectors identify the originating scouting organization, not the team whose robot was observed. Preserve tournament-key mapping and explicitly preserve the nontraining scope for these Dashboard projections. |
| [Get team source](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/manager/settings/getTeamSource.ts) and [set team source](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/manager/settings/addTeamSource.ts) | Old API responses can use `ALL_TEAMS`, `THIS_TEAM`, or an expanded selection array. `ALL_TEAMS` saves `EXCLUDE []`; `THIS_TEAM` saves `INCLUDE [user.teamNumber]`. | Existing UI presets map to those rule objects. V2 preference reads return the complete rule, avoiding loss of mode through a display-oriented array. “This team” means the user's source team, not a viewed opponent. |
| [Get tournament source](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/manager/settings/getTournamentSource.ts), [set tournament source](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/manager/settings/addTournamentSource.ts), and [combined settings update](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/manager/settings/updateSettings.ts) | Legacy routes accept or return expanded tournament/team arrays while storing rule objects. | Migrate from the stored rules, not from the lossy read response. V2 uses typed `teamSourceRule` and `tournamentSourceRule` objects consistently across bootstrap, preferences, drafts, and writes. |
| [Legacy array compression](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/lib/migrateDataSources.ts) | `arrayToRule` chooses exclusion at or above half of the current catalog and uses empty exclusion when all current sources are selected. | Keep this behavior in the old route adapter if required for compatibility; do not apply it when saving an explicitly chosen v2 rule. Complementing an include list against today's catalog changes future-source behavior. |
| [Legacy match list](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/manager/getMatches.ts) | The match handler explicitly puts the user's own source team back into its local rule before querying coverage. | Preserve any required own-workspace operational coverage as a separately named projection. Do not silently reinsert that source into selected analytical observations; an explicit empty include remains empty. |
| [Legacy personal report flag](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/manager/scoutreports/setScoutReportFlag.ts) | Flag changes maintain a per-user relation and can change shared report reliability after more than two flags; verified, bad-report, and system-flagged reliability states are exempt. | V2 personal flags must remain personal read-workflow annotations, with no automatic mutation of shared reliability. Do not route a member's flag through the legacy shared-reliability side effect. Preserve reliability provenance when migrating existing rows. |
| [Legacy picklist list](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/manager/mutablepicklists/getMutablePicklists.ts) and [picklist update](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/manager/mutablepicklists/updateMutablePicklist.ts) | Lists derive visibility through the author's current team; updates permit affiliated same-team users without a role check and replace `authorId` with the editor. | V2 shared writes require admin. Record immutable workspace ownership and creator attribution separately from `updatedBy`. A member may read shared picklists but never edit them; an author moving teams must not transfer workspace data. |
| [Legacy report note update](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/manager/updateNotes.ts) | Editing requires `SCOUTING_LEAD` and a report belonging to that source team; it updates the note in place. | Preserve the own-source management boundary under admin. V2 additionally preserves original report content and explicit correction history; cross-workspace source visibility does not grant correction rights. |
| [Legacy account deletion guard](https://github.com/HighlanderRobotics/lovat/blob/e4c51be205d0c307df366ec0bbc98f406f3d17cc/apps/server/src/handler/manager/deleteUser.ts) | The current handler refuses to delete a team's only scouting lead, using a separate count and delete. | Preserve the last-admin invariant, using transactional concurrency protection across deletion, removal, or role changes. Do not reproduce the count/delete race. |

## Canonical saved source rules

Keep these exact preference field names and item types:

```typescript
type SourceRule<T extends number | string> = {
  mode: "INCLUDE" | "EXCLUDE";
  items: T[];
};

type SourcePreferences = {
  teamSourceRule: SourceRule<number>;
  tournamentSourceRule: SourceRule<string>;
};
```

The default for newly initialized preferences is:

```json
{
  "teamSourceRule": { "mode": "EXCLUDE", "items": [] },
  "tournamentSourceRule": { "mode": "EXCLUDE", "items": [] }
}
```

`EXCLUDE []` selects every currently authorized source. `INCLUDE []` selects none. `INCLUDE [8033]` selects observations **from** source team 8033, regardless of which robot those observations describe, provided the caller is authorized to use them. `EXCLUDE [8033]` selects the other authorized sources. Tournament rules apply the same set operation to string tournament keys.

Canonicalize mode/items for hashing and persistence by validating, deduplicating, and sorting; preserve the mode itself. Limits are at most 1,000 items per rule, positive safe integer team numbers, and nonempty case-sensitive tournament keys of at most 128 characters. Both empty arrays are valid. Null, missing required rule fields in a submitted rule, an invalid mode, or mixed item types are invalid. A PATCH may omit an entire rule to leave it unchanged. Do not use missing/corrupt stored settings as a signal to initialize all-source access; report `503 source_preferences_unavailable` and repair through a validated migration/maintenance operation before restoring normal reads. The ordinary revisioned Settings flow must not bypass validation or invent an all-source default when the stored representation is corrupt.

The two modes intentionally differ as catalogs change. An inclusion list stays restricted to its named selectors; an exclusion list includes newly authorized sources unless their selectors are excluded. Stale or currently unmatched selectors remain stored without granting access or exposing their metadata. Active season and event context limit the query, but switching them must not erase tournament selectors from other seasons. The presets in the existing source dialogs express these rules; no new source-editor page is required.

## Selection, authorization, and resolved IDs

Apply selection in this order:

1. Authenticate the caller and establish active workspace, role capabilities, source grants, and their current revisions. Admin grants full access to the caller's workspace, never automatic access to another workspace.
2. Construct the catalog of authorized sources for the requested data class. A source preference cannot add a grant. Map legacy source team numbers through the registered-team/workspace mapping and tournament keys through the event mapping; do not equate a numeric team number with an opaque workspace ID.
3. Resolve each saved include/exclude rule within that catalog and the page's fixed season/event context. Preserve an explicitly empty resulting set as an empty predicate. Do not omit the predicate and accidentally select everything.
4. Where a resource contract permits explicit query arrays, replace only that named default axis with the validated explicit scope. Other axes continue to use saved rules. Reauthorize explicit workspace IDs; denied selection returns `403 source_scope_denied` without disclosing foreign metadata.
5. Attach normalized rule/catalog/visibility revisions and the resolved IDs to cache and query metadata. A change of source authorization, role, or catalog must trigger the appropriate invalidation before releasing private data or `304`.

`sourceWorkspaceIds` and `eventIds` remain useful as **resolved** request, analytical snapshot, or saved picklist fields. They are not aliases for the durable source rules. A saved picklist freezes its specified scope and ranking input revisions; changing personal source preferences does not rewrite existing picklists. Public official results may still display when selected scouting observations are empty, with missing scouting metrics shown as unavailable rather than zero. The API's limits on explicit query arrays do not truncate the authorized catalog used to resolve `EXCLUDE []`.

## Role transition and compatibility boundary

| Legacy stored/wire role | V2 wire role | Product label | Shared-feature policy |
| --- | --- | --- | --- |
| `SCOUTING_LEAD` | `admin` | Admin | Full access to resources owned by the active workspace, subject to data integrity and cross-workspace boundaries. |
| `ANALYST` | `member` | Member | Read access or no access. Custom Forms, shared Picklists, and Match Strategy are readable; shared creates and edits are denied. |

This is a permission change as well as a copy change. A legacy analyst who previously edited a mutable picklist becomes a v2 member without shared write access. Creator attribution does not override the role. Existing creator-private resources may remain hidden from members, but active workspace admins can manage them. Personal profile/preferences/favorites/report annotations and own sessions follow the explicitly bounded self-service policy in [authentication and permissions](auth-and-permissions.md); they must never become a shared-resource write path.

Use a total, tested role mapper at the compatibility boundary. Unknown values fail closed; never infer admin from a display label or fall back from an unrecognized enum to a privileged role. Preserve the old enum and wire formats for still-running legacy consumers until their coordinated migration is ready. Figma frames retaining historical role labels are source evidence, not instructions to display old names in the new app. No code/schema rename is performed by this documentation revision.

## Migration and acceptance requirements

Before replacing a legacy path, record its existing fields, identity mappings, role checks, source predicates, and unusual side effects. Link that evidence in the affected resource contract. Preserve intended behavior explicitly and document deliberate changes; an API adapter must not quietly inherit legacy write permissions. Use populated fixtures from the schema shape, without production private data.

Required cases:

- Both role mappings, unknown-role denial, admin access to all own-workspace resource visibilities, member reads of shared Forms/Picklists/Strategy, and member denial for every shared mutation even with a valid ETag or replay key; exercise the explicit personal/read-derived exceptions separately.
- Transactional last-admin protection under concurrent membership/account changes, and member demotion invalidating admin editor capabilities and queued shared writes.
- Exact preservation of valid numeric and string rule selectors, empty include versus empty exclude, nonempty include/exclude, array-order equivalence, duplicate normalization, and no implicit mode conversion.
- New authorized sources entering an exclusion rule but not an inclusion rule, cross-season tournament retention, source revocation with stale selectors retained safely, and corrupt stored rule denial without an all-source fallback.
- Stable mappings between source team numbers and workspaces, tournament keys and events, competition team IDs and source organizations; ambiguous historical ownership is quarantined until reconciled.
- Empty selected observations remaining empty across match coverage and cached views; any own-workspace operational projection is explicitly separate and cannot change the user's analytical selection.
- Personal flags not changing shared reliability, admin corrections preserving report provenance, and picklist edits preserving creator/workspace identity even after the original author moves teams.
- Read-only member pages producing no hidden creates/autosaves, cache/ETag behavior after role/source changes, and offline snapshots never widening the saved rule to the cached subset.

See [API conventions](../api/conventions.md#source-rule-contracts), [data model](data-model.md), [offline synchronization](offline-and-sync.md), and [testing](../quality/testing.md) for the shared implementation contracts.

## Onboarding compatibility

Inspected baseline `e4c51be205d0c307df366ec0bbc98f406f3d17cc`:

| Existing code | Observed behavior and rewrite boundary |
| --- | --- |
| [Flutter onboarding](../../../apps/dashboard/lib/pages/onboarding/onboarding_page.dart) and [onboarding routes](../../../apps/server/src/routes/manager/onboarding.routes.ts) | Profile/username, team search and registration status, existing team code, new registration, email, optional website and pending verification are separate states. Preserve existing completed accounts; replace the page-index state with server-derived bootstrap. |
| [checkCode](../../../apps/server/src/handler/manager/onboarding/checkCode.ts) | Matches legacy registered-team code and sets user teamNumber. Preserve eligible code compatibility but submit in POST body and explicitly create Member membership; do not inherit client role or expose codes. |
| [addRegisteredTeam](../../../apps/server/src/handler/manager/registeredteams/addRegisteredTeam.ts) | Creates RegisteredTeam, generates legacy six-character code, sets SCOUTING_LEAD, sends email; fullRegistration toggle can require approval. Do not copy early role grant or Math.random secret generation. New v2 claim does not authorize workspace before final approval. |
| [approveTeamEmail](../../../apps/server/src/handler/manager/onboarding/approveTeamEmail.ts), [checkRegisteredTeam](../../../apps/server/src/handler/manager/registeredteams/checkRegisteredTeam.ts), [approveRegisteredTeam](../../../apps/server/src/handler/manager/registeredteams/approveRegisteredTeam.ts) | Email verification is separate from teamApproved; registration status may also require website when fullRegistration enabled. Retain those gates, use trusted claim evidence, do not assume live toggle value. |
| [setNotOnTeam](../../../apps/dashboard/lib/reusable/lovat_api/onboarding/set_not_on_team.dart) | Existing skip calls /v1/manager/noteam. Preserve deliberate no-team choice without granting fake membership; scope v2 to account-level and explicit public-only access. |

Migration must distinguish null/incomplete username, verified/approved legacy team, pending legacy registrant, established membership and explicit skip. Mark completed legacy onboarding as complete, preserve user IDs and valid source rules, map pending claims without granting new rights, and do not reissue old team codes or change Collection authentication. During coexistence, serialize both registration paths against one canonical unique team mapping or disable v2 creation until migration makes one writer authoritative. Do not infer approval from contact email alone. Verify old registration policy, required evidence and operational review before production; legacy source inspection does not establish live toggle or approval status.

## Scouting and prediction compatibility

Verified in the unchanged main baseline `e4c51be205d0c307df366ec0bbc98f406f3d17cc`:

| Existing code | Observed behavior and rewrite boundary |
| --- | --- |
| [Scouter roster](../../../apps/server/src/handler/manager/scouters/getScouters.ts), [progress page](../../../apps/server/src/handler/manager/scouters/scoutingLeadProgressPage.ts), [reports by scouter](../../../apps/server/src/handler/analysis/scoutingLead/scouterScoutReports.ts) | Legacy scouters use UUID and source-team ownership, with archived flag; progress is lead-only and derives tournament progress partly from match data with nontraining reports. Keep attribution, nontraining exclusion and archived history; intentionally permit member reader summaries while admin manages shifts. Do not use “matches with any report” as the finalization or missed-assignment clock. |
| [Get schedule](../../../apps/server/src/handler/manager/tournament/getScouterSchedule.ts), [add shift](../../../apps/server/src/handler/manager/tournament/addScouterShift.ts), [update shift](../../../apps/server/src/handler/manager/scoutershifts/updateScouterShift.ts) | Legacy schedule uses start/endMatchOrdinalNumber, six team1–team6 arrays, sourceTeamNumber and tournamentKey; checks range overlap and duplicate scouters. Preserve semantic six-slot structure and overlap validation; map actual legacy ordinal/station order with fixtures; v2 uses stable match IDs and ETag/revision. Do not create a custom Form for regular scouting or break Collection schedule readers. |
| [Match prediction](../../../apps/server/src/handler/analysis/predictions/matchPrediction.ts) | Six required numeric team query fields, source-dependent cache, sorted team sets per alliance, returns winning probabilities and alliance data. Keep shared model concept and source scope; v2 supports incomplete selection, explicit tie/missing state, stable slot identity, duplicate rejection and versioned snapshot. Sort teams only if model is proven slot-invariant. |
| [Alliance page](../../../apps/server/src/handler/analysis/predictions/alliancePage.ts) | Three-team inputs, average points, role, auto paths and fuel-related values. Uses fallback IMMOBILE when role missing. Preserve eligible metric adapters and shared batching; do not copy missing-as-immobile fallback, paths or fixed 2026 labels into this phase. |
| [Qualification prediction](../../../apps/server/src/handler/analysis/predictions/qualRankingPrediction.ts) | Existing event-key source-dependent ranking calculation and insufficient-data behavior. Preserve event provenance and reuse reviewed model logic where valid; compute against synchronized official facts, explicit remaining-match and season ranking assumptions rather than synchronous provider fetch or invented 2027 rules. |

Test the legacy-to-v2 station mapping against actual six-slot fixtures, schedule revision changes, old-client readers, protected completed assignments and simultaneous writers. Treat standard scouting write enablement as a compatibility gate; all reads can be developed before it. Review formulas, calibration and unit semantics with analytics owner; these files are evidence of current route behavior, not validation of the legacy prediction model.
