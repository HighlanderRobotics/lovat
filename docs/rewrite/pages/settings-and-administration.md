# Settings and administration

**Design evidence:** Settings and administration frame groups in the [design index](../scope-and-design-index.md). **Requirements:** SET-001–018. **Contracts:** [settings/admin API](../api/settings-and-administration.md), [media/export jobs](../api/media-and-jobs.md), [auth](../api/auth.md).

## 1. Settings landing

Entry is the profile/avatar from the app shell. The header shows current user display name and email; tapping it opens the designed own-profile page. Rows show current tournament, Team Source and Tournament Source summaries. Lead-only sections show API keys, export and team management; both role variants show Contact us and Log out. The API's capabilities, not a client role-string comparison alone, determine actions.

Load the preference/profile snapshot from bootstrap, then canonical resources as needed. Do not call an endpoint per row. “All”, “Just my team” and “Just this tournament” must accurately describe effective authorized selection. A lost source updates the summary and shows a notice; it must not widen to all sources silently. A stale cache is visible, but sensitive actions require online verification.

**API:** `preferences.get`, `profile.get`, `workspace.get` when the management summary is needed. **States:** partial profile without avatar, unavailable preference options, offline cached settings, revoked role. **Acceptance:** SET-001 checks both role layouts and deep-link authorization; SET-002 checks long name/email and 200% text scale.

## 2. At tournament selector

Open with the saved current event selected. Rows are unique real events, ordered by the contract; repeated Chezy entries in the frame are placeholder content. Selection is staged. Apply changes is disabled when unchanged, submits once when changed, then returns to Settings with the designed saved notice. Back discards only the staged selection. Selecting an event changes Home/Strategy's operational event; it does not automatically rewrite historical data-source filters unless the user had explicitly chosen the follow-current-event mode in a future design. Draft 1 stores explicit IDs.

**API:** `preferences.options` with `kind=current_events`, `preferences.update`. Update dependent query scope atomically after acknowledgement, or display a local-pending preference when offline. If the chosen event no longer exists/is selectable, preserve the current value and offer a valid selection. **Acceptance:** SET-003 covers unchanged/apply/cancel, event removal, offline known-event selection and stale ETag.

## 3. Data-source selectors

Team Source means the organizations whose scouting data is used; it does not mean the competition teams being analyzed. Rows may display “Team 8033”, but values are `sourceWorkspaceIds`. Only authorized sources appear. “Just my team” stages the active workspace only. “Select all” stages the explicit all-authorized mode. Tournament Source similarly selects data events; “Just this tournament” stages the current event. `null` means all currently authorized sources/events in the selected season; a nonempty list is an explicit subset. Empty selection is invalid.

Apply validates the whole preference change, persists it and invalidates scope-keyed summaries, charts, reports and picklist previews. Existing saved picklists retain their captured scope until explicitly edited/recomputed according to the Picklist contract; changing global sources does not silently change a saved shared ranking. A selector can search locally among downloaded options and page further options; it must not treat the first page as the complete universe for Select all.

**API:** `preferences.options` with `kind=source_workspaces|source_events`, `preferences.update`. **States:** no additional authorized sources, partially removed saved scope, unavailable option page. **Acceptance:** SET-004–005 verify source authorization, all-mode semantics, cancellation and no stale-query bleed.

## 4. Manage team and contact email

Lead enters Manage Team to see competition team number, verified contact email, member count and season statistics. Reports submitted, matches scouted and tournaments scouted each have explicit counting definitions in the API; avoid counting multiple reports as multiple matches. Tapping members or Promote Analysts enters the corresponding designed page.

Editing team email opens the current dialog. Validate syntax, create a pending change, then show Check your inbox with Resend and Cancel. The old verified address remains authoritative until the single-use verification link is consumed. Resend has a cooldown; changing the draft invalidates the previous challenge. Verification completion refreshes the existing dialog to the designed success state. Do not require a new verification-status page. The link handler is an application/deep-link boundary returning to the same dialog.

**API:** `workspace.get`, `workspace.requestEmailChange`, `workspace.emailChangeStatus`, `workspace.resendEmailChange`, `workspace.cancelEmailChange`, `workspace.verifyEmailChange`. **States:** pending, expired, resend throttled, already verified, revoked lead, offline unavailable. **Acceptance:** SET-006–007 cover the whole challenge lifecycle and ensure a pending address is not exposed as verified.

## 5. Members, promotion and profile

Member list shows stable identity, name and role. Tapping opens viewer or lead-action detail based on capability. Promote Analysts lists eligible analysts; selections persist while filtering. The primary action uses the selected count, then confirms before one atomic promotion. Remove already-promoted/ineligible users from eligibility and explain conflicts without promoting an unreviewed extra set.

A lead's “Remove account” action is interpreted as **remove this membership from the current workspace**, not delete another person's global identity. Proposed copy is “Remove from team”; this resolves ambiguous Figma wording and needs design review. It revokes workspace access and invalidates cached authorization. It preserves historical report attribution through a non-login author reference. The last active lead cannot leave or be removed without an explicit succession path; no succession page is invented here.

Own profile supports rename, logout and Delete my Account using current dialogs. Rename trims whitespace and preserves Unicode. Account deletion is a separate explicit, recent-auth operation affecting the identity and its memberships; it must explain that effect, prevent last-lead orphaning, revoke sessions and return to the existing signed-out boundary. Retention of authored reports follows the data policy; UI must not promise that deleting an account erases team-owned historical data.

**API:** `members.list/get/promote/remove/update`, `profile.get/update/delete`, auth logout. **States:** empty filtered members, changed role, member removed while open, promotion conflict, account deletion rejected for last lead. **Acceptance:** SET-008–010 cover batch atomicity, viewer/lead/own action matrix, self-removal and attribution retention.

## 6. API key management

Lead sees name, last used and request count; no existing secret is returned. Never-used keys show “Never” and zero count. Counts are delayed operational summaries with an `asOf` timestamp, not transaction-critical accounting. Single and multiple selection enable only permitted actions.

Create opens the designed name/warning dialog. After the server succeeds, the one-time secret dialog offers an explicit copy action and Done. Do not auto-copy or include the secret in analytics, URL, logs, crash reports, screenshots or ordinary cache. If the result is lost after creation, the safe recovery is revoke and create another key, not a reveal endpoint. Rename retains identity and secret. Revoke shows the specific key/count and immediately disables new authentication after the documented revocation bound.

These are credentials for a separate authorized public API policy. They are not session tokens and must not be accepted for privileged `/v2/app` user operations. The designed warning should explain the actual read-only workspace scope before release; if broader permissions are ever desired, they need a designed scope picker.

**API:** `apiKeys.list/get/create/rename/revokeMany`. **States:** no keys, expired create attempt, lost one-time response, partial usage telemetry, stale rename/revoke confirmation. **Acceptance:** SET-011–013 verify one-time secret handling, no secret persistence, replay behavior, immediate revocation policy and two-workspace isolation.

## 7. Export data

The page offers By report, By team, and By team and match. Select one mode and submit through a primary Export action. **Proposed detail:** the reference has insufficient completion/action state, so add the action and progress/result feedback using the existing page layout, without a new export-management destination. Show active event/source scope and the requested granularity before starting.

Create an asynchronous job, show queued/running state, and poll with backoff while this page remains relevant. When ready, download through the authorized media/job flow and invoke the OS share/save adapter. The output is CSV with documented columns and safe escaping. A row per team is an aggregate over the selected scope, not a randomly selected report. A report export preserves provenance. An expired download can be regenerated/re-authorized without silently broadening scope.

**API:** `exports.create`, `exports.get`, `exports.download`. **States:** no eligible data, queued, running, complete, failed, expired, offline and permission revoked. **Acceptance:** SET-014–015 check row grain, aggregation, formula-injection protection, large output streaming, cancellation of polling and scoped download authorization.

## 8. Contact us and logout

Contact has visible Subject and Message fields; the designed counter implies a 280-character message maximum. Proposed subject limit is 120 characters. Validation keeps entered text. Send is explicit and online-only; pending contact text is a local draft, never automatically sent after reconnection. Success returns to Settings with Message Sent only after the server accepted durable delivery work. A delivery failure remains a server support concern and must not create duplicate tickets on retry.

**API:** `contact.create`; auth logout. No tool in this documentation task sends a real message. **Acceptance:** SET-016–017 verify idempotent submission, no content in analytics and failure recovery. SET-018 verifies local logout works without connectivity, handles unsent drafts deliberately and clears sensitive visible state.

## Shared implementation, motion and analytics

Settings uses shared selection-list, profile, confirmation and notice components. Feature stores hold staged selector values separately from persisted preferences. Administration mutations require a current online session and never enter the generic offline outbox. Use MOT-004–006, MOT-010, MOT-012 and MOT-017; avoid animating every settings row on entry.

Emit `preferences_saved`, `workspace_email_change_requested`, `members_promoted`, `member_removed`, `profile_updated`, `api_key_created`, `api_keys_revoked`, `export_requested`, `export_ready` and `contact_submitted` with safe enum/count/status properties. Never include emails, names, message text, member lists, secrets or export contents in event payloads. Server success events are authoritative for mutations.
