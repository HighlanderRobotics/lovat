# Forms: mobile page specification

Status: implementation proposal grounded in the current Magnolia v2 frames. This document describes the Dashboard's form management and inspection flows. It does not add a response-entry application, Collection work, MDEF, or a form-wide analysis page.

Related contracts: [Forms API](../api/forms.md), [API conventions](../api/conventions.md), [Magnolia](../design/magnolia.md), [motion](../design/motion-and-feedback.md), [testing](../quality/testing.md), and [analytics](../quality/analytics.md).

## 1. Scope, ownership, and navigation

The Forms navigation entry opens `/dashboard/forms`. A form owns three content tabs: Questions, Assignments, and Responses. Settings opens from that form's existing action control. The route model uses stable IDs, for example `/dashboard/forms/:formId/questions`; it never navigates by title, list position, Figma node ID, or displayed team number.

The authenticated session supplies the active workspace. **Admins** have full management access to their workspace's forms; **members** can inspect visible custom forms, definitions, coverage, assignments, and active responses without editing them. `forms:manage` and `responses:manage` are admin-only capabilities, including for a resource the member originally created before a role change. Source grants authorize reading another workspace's data, never administering it. Capability flags tailor the UI; every API request independently checks authorization. A public template exposes its published definition, never its originating workspace's responses or assignments. Historical “scouting lead” and “analyst” design labels map to **Admin** and **Member** in product copy; Figma evidence remains unchanged.

The member variant reuses the designed tabs, question previews, assignment summaries, response detail, and Settings layout in read-only mode. Hide Create, Add question, bulk selection/delete, drag handles, Manage, automatic assignment, editable shift actions, Save, intake toggles, publication, duplicate, correction/void, and Delete. Display saved metadata and intake status as text rather than live inputs. Question taps open the existing preview using the saved definition; opening a page must not initialize a dirty editor or enqueue a save. Management-only deep links show the shared access-denied state and a return action to the readable form. Members may export only their authorized visible response scope through the existing export action; this read-derived job does not grant form management or access to voided/audit records.

On phone, keep the form title, back control, content tabs, and active selection legible at the canonical 393 px design width and at narrower supported phone widths. Sticky action areas include the safe area and enough scroll padding that they never cover the last row. The keyboard must not hide the focused field, validation message, or Save control. Form tabs preserve their own scroll/filter state; returning from a question or response restores its originating row and tab.

### Design inventory

| View | Canonical Figma evidence |
| --- | --- |
| Library and empty state | [5706:4302](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5706-4302), [5836:6423](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5836-6423) |
| Create, template search, template preview | [5706:4886](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5706-4886), [5706:5102](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5706-5102), [5733:8513](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5733-8513) |
| Questions and selection/delete variants | [5708:5331](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5708-5331), [5708:6243](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5708-6243), [5708:6581](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5708-6581), [5708:6688](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5708-6688), [5733:8019](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5733-8019) |
| Type picker and question editors | [5712:6895](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5712-6895), [5712:6986](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5712-6986), [5712:7346](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5712-7346), [5712:7470](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5712-7470), [5712:7525](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5712-7525), [5733:7734](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5733-7734); [option description 5733:7863](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5733-7863) |
| Question previews | [Rating 5782:11432](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5782-11432), [text 5782:11462](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5782-11462), [photo 5782:11481](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5782-11481), [single 5782:11502](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5782-11502), [multiple 5782:11547](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5782-11547) |
| Coverage | [5737:8597](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5737-8597), [5737:8980](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5737-8980), [5744:6379](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5744-6379); expanded [5758:9721](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5758-9721), [5758:10310](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5758-10310); filters [5749:7018](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5749-7018), [5749:7333](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5749-7333) |
| Team assignment manager and automatic assignment | [5758:10845](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5758-10845), [5763:11297](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5763-11297) |
| Team-match shifts and editor | [5763:11608](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5763-11608), [5763:11979](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5763-11979); [delete 5763:12472](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5763-12472) |
| Alliance-match shifts and editor | [5766:12707](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5766-12707), [5766:12874](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5766-12874) |
| Responses and individual response | [5781:6647](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5781-6647), [5781:6734](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5781-6734), [5781:7329](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5781-7329); [5782:7862](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5782-7862), [5782:8220](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5782-8220), [5782:8286](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5782-8286) |
| Settings and irreversible deletion confirmation | [5782:8400](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5782-8400), [5782:11283](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5782-11283) |

Frame names are sometimes stale: several response and Settings frames are still named “Assignments.” The IDs and inspected content establish the intended view.

## 2. Shared data and editing rules

**FRM-001 — Definition identity.** A form has a stable `formId`, fixed target kind, current metadata revision, and zero or more immutable definition versions. Questions and choices have stable IDs. Answers resolve against the captured version, including the original title, scale, and option labels. Renaming a question must not rewrite historical answers.

**FRM-002 — Deliberate definition commits.** Typing, switching Type/Options, and opening Preview change a local editor draft. The designed **Save changes** action commits the complete candidate definition atomically through `forms.versions.create`. The client replaces only the edited question in its last-read definition; the server enforces `If-Match`. A successful commit creates a definition version; an unchanged save is disabled. Bulk question deletion commits once after confirmation. No version is created per keystroke. A separate Publish screen or button is unnecessary.

New scratch forms have no active definition and cannot accept responses. The first valid question Save creates their first usable version. Intake remains off until the admin enables **Accept responses**. Later question Saves activate a new version without changing the intake toggle. The server retains previous versions for historical interpretation; activating a new version never rewrites or invalidates previously accepted responses. Eligibility checks for newly arriving historical captures belong to the existing ingestion boundary, whose implementation is outside this scope.

**FRM-003 — Draft durability and concurrency.** Persist editor drafts under workspace, user, form, and base revision. Cached definitions and responses remain readable offline within the shared seven-day private-cache lease. Create and explicit Save for definitions, assignments, and shifts atomically persist the draft and a queueable command; show “Saved on this device · Pending sync” after that local transaction. Only a server acknowledgement permits “Synced.” Reconnect revalidates authorization and the original base revision before replay. Deletion, intake changes, template publication/sharing, and response corrections/void require a fresh online action. A timeout retains the idempotency key and draft; retry verifies the same command. A `412` keeps the draft and offers reload/reapply using the shared conflict dialog. Never silently overwrite another admin's question or assignment changes.

**FRM-004 — Counts and missing data.** A response is one distinct submission, even when two scouts answer the same target. Missing answers are absent, never numerical zero. Response count, targets covered, assignments completed, distinct teams, and matches completed are separate quantities. Show their labels and denominators explicitly.

**FRM-005 — Shared implementation.** `features/forms` owns definitions and metadata; question-editor components operate on typed drafts. `features/assignments` owns assignment and shift drafts; response viewers are read models. Repositories perform local reads and API calls. Screens do not call `fetch`, initialize database connections, or implement permission rules. Reuse Magnolia controls and shared submission/notice infrastructure. Dispose stale fetches when form, source scope, event, or tab changes; late responses cannot replace another scope's state.

All editing flows below are admin-only. When an admin becomes a member, immediately remove management controls after the role update is observed, stop autosave, and mark their local editing commands blocked. A server reauthorization check rejects a formerly authorized command with `403 permission_denied`; it cannot apply merely because its draft or idempotency key predates demotion. Preserve a blocked local draft only within its remaining read entitlement and cache lease, never replay it automatically after later promotion. Another admin may edit any server-persisted workspace form regardless of its creator. Device-only drafts are not remotely shared resources.

The [analytics catalog](../quality/analytics.md) owns event emitters. The mutation-success events named below are emitted once by the server after commit; the client records only views, intents, local queue state and safe failures. Receiving an acknowledgement must not create a second success event.

## 3. Forms library

Route: `/dashboard/forms`. The library shows the designed title/owner/response summaries and target identity. Search operates in the current authorized library; retain search and scroll when opening a form. Tapping a row opens its last-used content tab, defaulting to Questions. Create opens the creation page for users with management permission.

Distinguish the designed empty library from a search with no matches. The member empty state explains that no visible forms exist and omits the invitation to create; an admin retains the designed Create action. A failed refresh leaves existing rows visible with a retry notice and last successful update time. A revoked or deleted form disappears after reconciliation; stale direct links show the shared unavailable state without revealing another workspace's metadata.

Implementation: use paginated summary DTOs; do not download every response to count them. Initial loading uses row skeletons, then the shared short content reveal. Selection and search feedback use centralized motion; loading does not reset the bottom navigation.

API: `GET /v2/app/forms` — [forms.list](../api/forms.md#formslist). Row entry uses `GET /v2/app/forms/{formId}` — [forms.get](../api/forms.md#formsget).

Acceptance: **FRM-006 / T-FRM-LIBRARY** covers permission-filtered rows, debounce/cancel behavior, cursor continuation, empty/search/error distinction, returning scroll position, and no count inflation from duplicate submission retries. Analytics: `screen_viewed` with `screen_name=forms.library`; search events contain query length/category only, never query text.

## 4. Create form

Route: `/dashboard/forms/new`. The design supplies Name, Source (“Create your own” / “Find a template”), and Target: Team, Team in a match, Alliance in a match. Require a trimmed nonempty name. Scratch creation begins with an empty definition; a template prefills a copied definition and target. The user can rename the copy. A template's target cannot be changed while retaining incompatible questions/assignment semantics; choosing a different target starts a scratch definition after confirming draft loss.

Create records one idempotent command, disables duplicate taps, and opens the new Questions tab. Offline creation uses an explicitly local temporary draft identity and pending state; no local ID is sent as a server `formId` or shared in a canonical deep link. After creation succeeds, replace the local identity with the returned server ID in one local transaction, then release dependent definition saves using the initial canonical form ETag. Further locally drafted edits remain pending. A lost response followed by retry returns the same form. Back with entered content uses the shared discard/preserve draft behavior. A failure keeps the name, target, and chosen template; revoked authorization or a withdrawn template stops the queue for review.

API: `POST /v2/app/forms` — [forms.create](../api/forms.md#formscreate). Template selection uses the next section's read endpoints. No response or assignment data is copied.

Acceptance: **FRM-007 / T-FRM-CREATE** covers all three targets, duplicate taps/retries, template copy identity, invalid names, interrupted navigation, offline temporary-ID replacement/dependent saves, and first-definition/intake behavior. `form_created` is a server-confirmed outcome with target kind and `source=scratch|template`; omit the form name and do not emit a second client success event.

## 5. Template search and preview

Routes: `/dashboard/forms/new/templates` and `/dashboard/forms/new/templates/:templateId`. Search and target chips filter the published catalog. A row displays template name, public creator team, and target. Preview displays question order and type/scale summaries. Use template returns a specific immutable template version to the creation draft; it does not create the form yet. Back returns to the previous filtered list.

Cached previews may be read offline. Creation revalidates that the selected template version remains available. If withdrawn, preserve the user's creation inputs and show the existing retry/choose-another pattern. A template author updating their source form does not mutate an already selected or copied snapshot.

API: `GET /v2/app/forms/templates` — [forms.templates.list](../api/forms.md#formstemplateslist); `GET /v2/app/forms/templates/{templateId}` — [forms.templates.get](../api/forms.md#formstemplatesget); creation uses [forms.create](../api/forms.md#formscreate).

Acceptance: **FRM-008 / T-FRM-TEMPLATE** verifies filters, version pinning, no private response/assignment leakage, withdrawn templates, and independent IDs in copies. Analytics: `form_template_selected` with template ID/version and target; no definition text.

## 6. Questions list, selection, and deletion

Route: `/dashboard/forms/:formId/questions`. Show the designed three tabs, ordered question rows with type summary, and Add new question. Tapping a row opens its draft. Selection mode supports the designed bulk delete flow; Back first exits selection. Confirmation states how many questions will be removed and that existing responses keep their original definitions. Commit deletion as one new definition version. A committed definition requires at least one question, including when intake is off; do not allow deletion of the final question. A never-published scratch form can remain empty.

The first new question is Single select with blank title and no options. Save remains unavailable until valid. Do not create server-side placeholder questions when opening the editor. Question ordering is stable. Reordering, if enabled through existing shared list affordances, writes the same complete-version command and has a tap-based move alternative; it does not introduce a new page.

API: [forms.get](../api/forms.md#formsget); `GET /v2/app/forms/{formId}/questions` — [forms.questions.list](../api/forms.md#formsquestionslist); `POST /v2/app/forms/{formId}/versions` — [forms.versions.create](../api/forms.md#formsversionscreate).

Acceptance: **FRM-009 / T-FRM-QUESTION-LIST** covers blank new questions, select/cancel/delete, all-or-nothing saves, historical response preservation, concurrent saves, and stable order. Emit `form_definition_saved` after acknowledgement with change kind and question count. Use shared selection, collapse, removal, and success-feedback motion.

## 7. Type, options, and question previews

Route: `/dashboard/forms/:formId/questions/:questionId`, or `/questions/new` for a local draft. Type and Options are editor tabs, not separate server records. Switching type retains the common title/required draft, resets incompatible type-specific values after confirmation, and allocates a new question ID when replacing an existing question with a different type. The old ID remains only in previous versions.

All editors read [forms.questions.list](../api/forms.md#formsquestionslist) or the cached current version and save through [forms.versions.create](../api/forms.md#formsversionscreate). Option editing and previews make **no network request**. Validation constraints are defined in the [question schemas](../api/forms.md#question-and-answer-schemas).

| Designed editor | Specific behavior and implementation |
| --- | --- |
| Rating | Title, Required, Minimum value, Maximum value, and a hint for each endpoint. Accept bounded integers; require minimum below maximum. Preview uses exactly the unsaved scale and hints. Changing the scale retains historical scales; downstream aggregation must not silently combine incompatible scales. |
| Short answer | Title, Required, and Hint. Display the hint as supporting/placeholder text according to Magnolia. Text limits are a common contract constraint, not a new configurable field. Preserve line breaks and Unicode in answers; treat all text as plain text. |
| Photo | Title, Required, and Maximum photos. Show a numeric count control with limits. Preview simulates attachment tiles locally; it does not upload media or request permissions solely to inspect a form definition. |
| Single select | Title, Required, ordered options, and optional per-option description. The Edit Option dialog edits label/description in the local draft; Cancel restores the previous value. Enforce nonblank, distinguishable labels and stable IDs. An answer contains one option ID. |
| Multiple select | The same choice model plus minimum/maximum selections. Show the constraint in the preview. Optional unanswered and an explicitly selected empty set have different representations; Required makes at least one choice necessary. Changing option count revalidates bounds instead of silently discarding selected options. |

Preview is a shared sheet/dialog using the same answer renderer as response inspection where appropriate, with temporary answer state. Closing it discards answers but preserves editor fields. Return focus to the triggering control. Any preview image is local transient data; never create an actual report, coverage completion, analytics answer event, or server response.

Acceptance: **FRM-010 / T-FRM-QUESTION-TYPES** checks every type, min/max boundaries, required behavior, duplicate choices, descriptions, Unicode, invalid draft persistence, changing type, and original-version rendering. **FRM-011 / T-FRM-PREVIEW** proves all five previews use unsaved configuration and perform no submission/media upload. Analytics: `form_question_previewed` with type only. Motion uses shared tab focus, dialog entrance, control feedback, and reduced-motion behavior.

## 8. Assignments: team coverage

Route: `/dashboard/forms/:formId/assignments`, for a Team target. The selected event defines the eligible roster; the user's source filters do not authorize assigning another workspace's scouters. The designed filters distinguish assignment status and submitted status. A team row shows identity, assignees, and accepted response count; a target can be covered while an additional assigned scouter remains outstanding.

The summary shows `coveredTargets / eligibleTargets`, not a percentage derived from the currently filtered rows. Filtering changes visible rows and returns `visibleTargets` separately. A target with multiple responses counts once for coverage. A zero denominator produces “No eligible targets,” not `0/0` or 100%.

API: `GET /v2/app/forms/{formId}/coverage` — [forms.coverage.get](../api/forms.md#formscoverageget); `GET /v2/app/forms/{formId}/assignments` — [forms.assignments.get](../api/forms.md#formsassignmentsget). Manage opens the existing assignment manager.

Acceptance: **FRM-012 / T-FRM-COVERAGE-TEAM** checks denominators, multiple responses, void/correction updates, assigned-versus-covered separation, empty rosters, and source isolation. Analytics: `screen_viewed` with target kind; filter events contain enum values only.

## 9. Assignments: team-match and alliance-match coverage

Use the same route for the form's fixed target. Team-match coverage presents R1–R3/B1–B3 slots for each match; alliance-match coverage presents Red/Blue. Group rows by schedule session and competition level using supplied event metadata. Preserve all slot positions when filtering: hide/dim individual target content or filter whole match rows according to the selected filter, never shift B1 into R1's location. Match expansion reveals the existing card and assigned scouts; it links to the designed match detail.

Coverage has target, fully covered match, and assignment denominators. A six-team match is fully covered only when all six targets are known and covered; an alliance form needs its two eligible alliances. Incomplete schedules count only known eligible targets, exclude incomplete matches from the fully-covered-match denominator, and show that scope. Do not present “missed” for a future match or fabricate a completion from a scheduled assignment.

API: [forms.coverage.get](../api/forms.md#formscoverageget), [forms.assignments.get](../api/forms.md#formsassignmentsget); expansion reuses the match-detail contract rather than adding a second match schema. `GET /v2/app/forms/{formId}/shifts` — [forms.shifts.list](../api/forms.md#formsshiftslist) supplies the management entry.

Acceptance: **FRM-013 / T-FRM-COVERAGE-MATCH** checks six/two-slot geometry, unknown schedules, multiple scouts, event changes, level filters, expansion state, and correct full-match counts. Use shared section expansion and status-color transitions; color always has a text/icon equivalent.

## 10. Manage team assignments and automatic assignment

Route: `/dashboard/forms/:formId/assignments/manage`. Load the assignment revision and eligible scouters once. The manager shows scouter cards and an explicit unassigned pool. Dragging a team between cards edits the local plan; tapping Move/Assign provides the same operation without drag. Auto-scroll within the list near screen edges; never steal ordinary vertical scroll without an intentional drag gesture. Completed or locked assignments remain visible and protected.

Automatic assignment opens the designed dialog for eligible scouters and maximum teams per scouter. Generate a **preview** that fills unassigned targets, balances load, respects capacity and existing/locked/completed assignments, and reports leftover targets. Identical inputs and base revision yield the same proposal. Applying the preview changes the local draft only. **Save assignments** submits one atomic command. Back with unsaved changes offers discard/keep editing. A schedule or assignment revision conflict preserves the draft for review; it must not silently rerun and save a different plan.

The dialog's sample helper says “0–60, one decimal.” Treat “one decimal” as copy requiring correction: a team allocation is an integer from 0–60. Zero adds no assignments and leaves all unallocated teams visible. Repeated fixture teams, repeated scouter names in one slot, and unrelated maintenance-note placeholder text in these frames are not production data rules.

API: [forms.assignments.get](../api/forms.md#formsassignmentsget); `GET /v2/app/forms/{formId}/assignees` — [forms.assignees.list](../api/forms.md#formsassigneeslist); `POST /v2/app/forms/{formId}/assignments/preview` — [forms.assignments.preview](../api/forms.md#formsassignmentspreview); `PUT /v2/app/forms/{formId}/assignments` — [forms.assignments.replace](../api/forms.md#formsassignmentsreplace).

Acceptance: **FRM-014 / T-FRM-ASSIGNMENTS** covers deterministic preview, capacity, explicit leftovers, duplicate same-target/scouter rejection, preserved completed work, drag/tap parity, cancelled drafts, atomic saves, and concurrent admins. Emit `form_assignments_saved` with target kind, changed count, and `source=manual|automatic|mixed`; no scouter names or assigned team list.

## 11. Shift managers and editors

Routes: `/dashboard/forms/:formId/assignments/shifts` and `/shifts/:shiftId`, with `/shifts/new` for a draft. Team-match slots use red/blue numbered stations; alliance-match uses named Red and Blue slots. Each slot can contain multiple distinct scouters. The editor uses a competition level and an inclusive start/end match range. Server match IDs and schedule order determine range membership; displayed labels are not parsed into identity.

Add, edit, duplicate, and delete operate on the local plan until Save assignments. A duplicate proposes the next available nonoverlapping range of the same length; if none exists it opens an incomplete draft requiring correction. Delete uses the designed confirmation. Drag-to-trash requires an explicit drop and visible target; cancellation restores the original card. Completed assignments are protected, and response records survive any future schedule changes.

Validate start before/equal end, both matches in the same event and level, no overlapping shift ranges, no repeated scouter in a slot, and no simultaneous assignment of one scouter to different stations. A schedule change invalidates the plan's schedule revision; review new geometry before resaving. Never infer assignments for unannounced playoff participants from team numbers copied from qualification matches.

API: [forms.shifts.list](../api/forms.md#formsshiftslist), [forms.assignees.list](../api/forms.md#formsassigneeslist); `PUT /v2/app/forms/{formId}/shifts` — [forms.shifts.replace](../api/forms.md#formsshiftsreplace). Coverage refreshes after the atomic save. The event schedule contract supplies range choices.

Acceptance: **FRM-015 / T-FRM-SHIFTS** covers inclusive endpoints, next-range duplication, overlaps, simultaneous station conflicts, completed protections, unassigned slots, schedule revisions, and response preservation. Reuse reorder/collapse/dialog motion and accessible move actions. Emit `form_assignments_saved` with `mode=shifts`.

## 12. Responses list and response detail

Routes: `/dashboard/forms/:formId/responses` and `/responses/:responseId`. The three list variants show the correct team, team-match, or alliance-match target, scouter attribution, and upload time. Search/filter within authorized scope; captured time and received time remain separate fields. Paginate individual submissions, never collapse them to one “latest” row per target. Returning from detail preserves filters and scroll.

Detail renders question order and labels from `formVersionId`. Ratings show their original scale; single/multiple choices resolve historical option labels; absent optional values show “Not answered”; photos show count, thumbnails, loading/failure state, and the shared viewer. Server-scoped media requests provide short-lived access; a missing image does not invalidate the rest of the response. Cached private images obey the local account/workspace boundary.

Correction/void capability is a backend rule; this document does not invent an additional response-edit page. Any management action enabled through the existing detail action pattern must use the shared confirmation/editor components and preserve the original submission with an audit revision. A voided response is excluded from normal counts and aggregates. Following a now-unavailable response link shows the shared unavailable state.

API: `GET /v2/app/forms/{formId}/responses` — [forms.responses.list](../api/forms.md#formsresponseslist); `GET /v2/app/forms/{formId}/responses/{responseId}` — [forms.responses.get](../api/forms.md#formsresponsesget); media uses the [media API](../api/media-and-jobs.md). Authorized correction/history/void use the explicitly defined [response lifecycle contracts](../api/forms.md#response-lifecycle).

Team Lookup reuses these detail routes. Rating drill-downs reuse its numeric template; choice answers reuse categorical breakdowns; text uses Notes; photos use the shared viewer. There is no extra “custom question drill-down” or form-wide analysis page.

Acceptance: **FRM-016 / T-FRM-RESPONSES** checks all targets/types, old definitions, missing-versus-zero, multiple submissions, media authorization, voided counts, text safety, and navigation restoration. Analytics: `form_response_opened` with target kind and answer-type counts; omit answer values, text, image URLs, and scouter names.

## 13. Form Settings, export, template publication, deletion

Route: `/dashboard/forms/:formId/settings`. Name and Description are editable; Description has the designed 280-character counter. Target is displayed but locked. Valid metadata changes autosave online after a short debounce or blur, serialized per resource revision; an in-flight save cannot overwrite a later edit. Offline text remains a durable local draft, resumed after reconnect and base-revision validation. Show local pending versus Synced through existing inline feedback. Invalid text remains in the draft. **Accept responses** requires online authorization and writes immediately after validation; a failed request restores the last acknowledged switch value and offers an explicit retry. It never enters the offline queue.

Export form data creates an asynchronous export of a fixed authorized snapshot, then uses the common job status/download flow and native share/download adapter. Publishing a template requires confirmation that the **definition** will enter the shared catalog; no answers, photos, assignments, or private example values are published. Duplicate, where exposed through the shared action menu, copies the definition into a new closed form.

Delete uses the existing irreversible confirmation. Successful deletion closes the form, removes it and its responses from normal workspace views, invalidates derived data, and returns to the library. No Undo toast or restore route is shown. Minimal audit/tombstone handling and physical retention are server concerns; the interface must not imply that deletion removes copies another workspace previously made from a published template.

API: `PATCH /v2/app/forms/{formId}` — [forms.update](../api/forms.md#formsupdate); `POST /v2/app/forms/{formId}/exports` — [forms.exports.create](../api/forms.md#formsexportscreate); `POST /v2/app/forms/{formId}/template` — [forms.templates.publish](../api/forms.md#formstemplatespublish); `POST /v2/app/forms/{formId}/duplicate` — [forms.duplicate](../api/forms.md#formsduplicate); `DELETE /v2/app/forms/{formId}` — [forms.delete](../api/forms.md#formsdelete). Export progress uses `GET /v2/app/exports/{exportId}`.

Acceptance: **FRM-017 / T-FRM-SETTINGS** covers autosave ordering, 280-character enforcement, locked target, invalid intake enablement, network failure, source-snapshot exports, publication data isolation, and irreversible deletion. Emit acknowledged `form_settings_saved`, `form_export_requested`, `form_template_published`, or `form_deleted` events. The analytics properties contain operation, type, counts, and result, never definition/answer contents.

## 14. Release evidence

**FRM-018 — Complete meaningful coverage.** The implementation must map every requirement above and every Forms API operation to unit/contract/integration or end-to-end evidence. Required admin phone journeys include create → question edit → preview → save; coverage → automatic preview → save; shift edit/conflict; responses → historical detail → photo; and Settings → failed autosave → retry. The member journey covers library → saved question preview → coverage → active response detail → read-only Settings/export, with no resource writes or autosave calls. Attempt every management endpoint directly as a member, including creator-owned forms, and verify `403` without changed rows, revisions, jobs, or audit mutation outcomes. Exercise admin-to-member demotion during an open editor and before offline replay, source-sharing revocation, offline cached reads, a restarted app with a local draft, reduced motion, large text, keyboard entry, and tap alternatives to every drag action.

Use deterministic synthetic fixtures for all three target kinds and all five question types, including two scouts on one target, an unanswered optional rating, an actual zero, a retired choice, a changed rating scale, and pending/missing media. Screenshot assertions verify hierarchy and geometry; semantic assertions verify persistence, authorization, calculations, and server effects. No screenshot-only success can establish these flows.
