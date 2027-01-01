# Restricted team switching (alpha pilot)

The global switch is intentionally restricted to Team 8033 and Team 8433, with explicit grants for individual existing user IDs. The migration grants no accounts access. This is not general multi-team registration or scouting-alliance sharing.

## Operator enrollment

After both team registrations are approved and email-verified, confirm the exact existing account ID and role with the operator. On an alpha/staging database only, run from `apps/api` with the correct database connection and built dependencies:

```sh
LOVAT_TEAM_SWITCH_ADMIN=1 bun tools/grant-team-switch.mjs '<existing User.id>' SCOUTING_LEAD ANALYST
```

Roles are specified in order **8033, 8433**; the active team's role must match the account's existing role. The command doesn't change the account's current team. It pins existing API keys and picklists, creates explicit grants, increments the context revision, and revokes old verified v2 sessions. Do not run against production or a deployment of the legacy server. Both client and alpha API must be updated before granting access. The account must be authorized to join both teams.

To revoke access, switch to the permitted primary team first (or use a controlled operator transaction to set the intended team/role), then remove the related grants and increment the context revision. Keys bound to the no-longer-granted inactive team cannot authenticate. Do not delete the user as a way of revoking switch access: that would cascade its author-owned records. No public join endpoint or regular team admin may grant, promote, remove or detach a pilot account.

## Behavior

- Settings exposes **Switch team** only if both grants are present and both teams remain verified and approved.
- A switch changes `User.teamNumber`, role and per-team source preferences in a single transaction. It applies to all signed-in Dashboard devices. The destination role is an operator-created grant, never a client input.
- The authenticated profile exposes a context token of the form `team:revision` for pilot users. The client includes `X-Lovat-Team-Context` on requests. Requests carrying an outdated scope are rejected, even after A → B → A. The app reloads its profile and clears active team caches rather than replaying old writes. Older clients cannot perform scoped operations for pilot accounts until updated.
- API keys remain associated with their original team. Keys never switch and the key list is scoped to the active team. Personal account data remains global; existing per-team private resources, assignments, reports, form definitions, picklists and scouting alliances do not move.
- Previously author-scoped picklists are pinned before the author's global team changes. New picklists store their owning team independently from the author.
- Verified v2 sessions for the account are revoked at a switch, and the active workspace membership reflects the new team/role. Reverify if a v2-only action needs a new binding. Existing non-pilot workspace memberships are not modified.
- Normal legacy member lists show the account only on the active team. The inactive team will not display the switcher as an active lead, so nominate at least one other lead when necessary.

## Verification

Use a disposable PostgreSQL database and the integration fixture in `apps/api/test/team-switch.integration.mjs`. It tests authorized and unauthorized switching, role changes, API-key pinning, independently scoped picklists, stale A → B → A contexts, and v2 session revocation. The script and UI do not themselves authorize any particular account.
