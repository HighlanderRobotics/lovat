# Offseason participant identities (alpha)

FRC numbers in TBA event remaps are not necessarily persistent teams. In an
offseason event, a temporary number such as 9971 may represent 8033B, and in
another event it may represent an unrelated robot (or the actual official
team 9971). Do not classify by numeric ranges.

## Data model and treatment

- Worker import resolves provider metadata's explicit numeric-to-suffixed
  participant mapping (B, C, and other letter suffixes). Both provider key forms
  resolve to the same numeric transport identifier at that event.
- `EventRobotBuild` stores a durable opaque row ID, event, provider participant
  key, temporary numeric identity, parent FRC number, variant, and display
  label. A composite foreign key binds match slots to the same event and
  number. There is no account membership or source authorization relationship
  between a parent FRC team and its temporary alias.
- Existing report UUIDs, source team, schedule station, and match keys remain
  unchanged. Collection still submits each selected match's numeric provider
  identifier plus tournament key. Schedule responses carry the label and build
  ID, so scouters need not memorize the temporary number.
- Exact-event analysis includes that event's aliases; broad numeric-team reads
  exclude explicitly aliased robots and all provider-classified offseason/preseason events, including unsuffixed entries that may represent rebuilds. A v2 team/build query resolves the build
  only within the selected season/events. Ordinary numeric teams retain their
  ordinary history. Distinct B/C variants never aggregate into their parent.
- There is no implicit cross-event linking even when the display label looks
  identical. Future season/rebuild continuity must be based on explicitly
  verified build linkage, never a re-used temporary number.
- Event-specific team lookup and roster use the display label. Regular team
  names/avatars are not overwritten by temporary aliases. Global numeric
  favorites/pit-form history are not shown for aliases in connected desktop
  team lookup because they are not scoped by robot build.
- Migration backfills only unambiguous suffixed provider keys from existing
  match slots, keeps all reports and forces the relevant offseason import
  metadata to refresh. Unknown legacy remaps without evidence require review;
  do not invent a mapping from 99xx numbers.

## Corrections

If the provider changes an established event mapping, imports fail closed
instead of silently moving report history to another robot. The operator must
confirm the correct provider identity and reconcile the affected match slots
and reports. No team can globally overwrite another team's participant identity
through a scouting account. A future supervised correction workflow should
show every affected report and require an audited transaction; no automatic
mapping reversal from a roster change.

## Verification

Use a disposable local PostgreSQL database and synthetic tournament keys only.
The new integration fixture puts the same numeric identifier in B, C, and a
regular-team event and an unsuffixed offseason event; tests exact-event reads, season-wide exclusion, distinct build
IDs, immutable provider identity, and cross-event foreign-key rejection.
