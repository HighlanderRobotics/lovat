# Desktop strategy collaboration

The desktop dashboard keeps personal draft data private by default. All shared requests use the authenticated team's Dashboard session (not API keys). Never use the unscoped browser draft store as a source of synchronized team data.

## Live draft

One durable alliance-selection document exists per registered team and event, regardless of the selected picklist. It stores the initial ranking baseline and ordered pick/cross-off actions, not scouting notes or derived metrics. A lead may create, record, undo or reset; analysts can read the shared state. The API validates the current event roster and ordered pick rules.

The client polls the server every three seconds while the view is open. Polls cannot overlap, and responses from older reads cannot replace a newer write. Mutations are conditional: each PUT carries the last observed revision (or `"new"` for first creation) and a UUID idempotency key. A database transaction checks the revision and commits an immutable receipt. Retries with the same key, actor and payload cannot duplicate a command; a stale revision returns 412. The interface disables editing before the initial load and while a mutation is in flight. It displays the committed snapshot rather than optimistically showing unconfirmed picks. On failure it waits for a fresh server revision. No offline mutation is represented as synchronized.

## Watch groups and match briefs

Personal watch groups and match briefings remain stored locally and isolated by account, workspace and event. The Team button explicitly loads a published team copy and offers to replace a personal draft or publish a snapshot. Publish requires a scouting lead and the last observed server revision; other members may read and copy. Brief writes additionally require the team to participate in the identified match, and assigned roles must belong to its official alliance. Published documents are visible to the same registered team only, never scouting alliance partners.

## Picklists

Partner rank-order merges are no longer offered. Existing independent picklists are preserved. Team-local collaboration and explicit sharing still use the authenticated workspace routes.

The authenticated route schemas are documented in the legacy API OpenAPI specification.
