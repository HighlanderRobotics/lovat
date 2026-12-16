# Design source and page allowlist

All frame IDs below belong to [Lovat 2027, Rewrite](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5494-3314). Replace the colon in an ID with a hyphen for a Figma `node-id` URL. This inventory was read from the file for this draft; it records design evidence, not a claim of formal design approval. Current frames coexist with older reference work on the same canvas.

One page may have many frames for selection, dialogs, empty results and success notices. Those variants are states of one implementation, not separate routes. Frame names occasionally disagree with visible content; the content and table below determine the intended meaning.

## Current mobile frame families

| Specification | Page/state | Figma node IDs |
| --- | --- | --- |
| App shell | Brand splash reference; current dock and shell | `5494:4987`; `5494:9404`, `5494:9502` |
| Login/onboarding | Welcome and sign-in (unified provider composition proposed; email/password mock is visual reference) | `5884:5608`, `5882:7204` |
| Login/onboarding | Display name, team finder, team code, register confirmation | `5882:7211`, `5882:7265`, `5882:7247`, `5882:7257` |
| Login/onboarding | Team email, inbox verification and data-source intro | `5882:7224`, `5882:7232`, `5882:7240` |
| Home/events | Home and team search | `5494:9404`, `5639:5229` |
| Home/events | Schedule, team filter, no schedule, no matching results | `5550:2991`, `5550:5053`, `5836:5919`, `5836:6344` |
| Home/events | Rankings and alternate sorts/views | `5550:5869`, `5565:3272`, `5564:3066`, `5569:3677`, `5569:3727`, `5569:3777` |
| Home/events | Alliances, pending and selection-time states | `5578:6056`, `5638:4760`, `5638:4861`, `5639:4980`, `5639:5048` |
| Team Lookup | Overview; partial overview | `5807:4478`, `5816:11851` |
| Team Lookup | Metrics, breakdowns, notes | `5796:4369`, `5796:4597`, `5796:4888` |
| Team Lookup | Numeric and categorical detail | `5796:5427`, `5796:5842` |
| Team Lookup | Single/multiple form groups; matches | `5796:5295`, `5803:6556`, `5810:10281` |
| Team Lookup | Empty notes, metrics, breakdowns, forms, matches | `5810:10160`, `5815:11668`, `5815:11715`, `5815:11762`, `5815:11807` |
| Matches/reports | Upcoming match, blue/red focus | `5835:5370`, `5835:5480` |
| Matches/reports | Completed match, blue/red focus, expanded report list | `5494:8284`, `5494:8396`, `5839:12422` |
| Matches/reports | Raw report overview/timeline and error reference | `5837:6770`, `5837:6860`, `5837:6535` |
| Matches/reports | Shared match card reference | `5494:9164` |
| Forms | Library, empty, creation, templates, template preview | `5706:4302`, `5836:6423`, `5706:4886`, `5706:5102`, `5733:8513` |
| Forms | Question list, selection, deletion, saved feedback | `5708:5331`, `5708:6243`, `5708:6581`, `5708:6688`, `5733:8019` |
| Forms | Question type picker; rating, short text, photo, single and multiple selection | `5712:6895`, `5712:6986`, `5712:7346`, `5712:7470`, `5712:7525`, `5733:7863`, `5733:7734` |
| Forms | Question previews | `5782:11432`, `5782:11462`, `5782:11481`, `5782:11502`, `5782:11547` |
| Forms | Team, team-match and alliance coverage; expanded/filter states | `5737:8597`, `5737:8980`, `5744:6379`, `5758:9721`, `5758:10310`, `5749:7018`, `5749:7333` |
| Forms | Assignments and auto-assignment | `5758:10845`, `5763:11297` |
| Forms | Shifts, edit/delete; alliance shift variants | `5763:11608`, `5763:11979`, `5763:12472`, `5766:12707`, `5766:12874` |
| Forms | Responses and details | `5781:6647`, `5781:6734`, `5781:7329`, `5782:7862`, `5782:8220`, `5782:8286` |
| Forms | Settings and delete confirmation | `5782:8400`, `5782:11283` |
| Settings | Admin and member variants (legacy frame labels: Lead and Analyst) | `5494:9502`, `5534:9982` |
| Settings | Current event, source workspaces, source events; unchanged/saved | `5495:3368`, `5495:3266`, `5494:10731`, `5510:6211`, `5510:6325`, `5510:6280`, `5512:6444`, `5512:6558`, `5512:6513` |
| Administration | Manage team and email verification | `5495:3686`, `5514:6677`, `5514:6779`, `5514:7236`, `5514:6886` |
| Administration | Member list, selection and promotion | `5495:3897`, `5516:7577`, `5495:4999`, `5510:5520`, `5495:3582`, `5516:7750`, `5510:6133` |
| Administration | Viewer, admin and own member detail; confirmation/rename (legacy lead label) | `5495:4302`, `5495:4628`, `5495:4659`, `5495:4973`, `5510:5323`, `5495:5287`, `5510:6046`, `5510:6096`, `5510:5896`, `5510:5968` |
| API keys | List, create, secret display, single/multiple selection, revoke and rename | `5516:8088`, `5518:8536`, `5518:8620`, `5517:8371`, `5518:8452`, `5519:8819`, `5519:8913`, `5519:9172`, `5519:9221`, `5519:9271`, `5519:9453`, `5519:9504` |
| Export/contact | Export granularity and primary Export Data action; contact form and sent notice | `5534:9744`, `5787:23667`, `5787:23755` |
| Picklists | Library and empty | `5842:27276`, `5842:27327` |
| Picklists | Weighted/manual table, settings and unlock confirmation | `5842:27450`, `5851:12500`, `5849:5961`, `5849:5777` |
| Picklists | Weight editor and per-team contribution | `5849:5602`, `5849:4978` |
| Strategy | Home and match overview | `5856:4927`, `5856:5203` |
| Strategy | Phase whiteboards, partner notes, editor | `5857:24178`, `5857:26924`, `5857:24455` |
| Strategy | Saved Match Plans | `5873:4893` |
| Strategy | Match Predictor: full, empty, partial/edit | `5873:5110`, `5875:5318`, `5875:5502` |
| Strategy | Alliance Viewer: full, partial, empty | `5875:5649`, `5875:5830`, `5875:5992` |
| Strategy | Predicted Qual Rankings | `5875:6171` |
| Scouting | Schedule, Scouters, Responses | `5875:6243`, `5880:6393`, `5880:6493` |
| Scouting | Reuse Forms shift manager, selector and coverage components | `5758:10845`, `5763:11608`, `5763:11979`, `5763:12472` |

### Naming corrections

`5810:10281` is the Team Lookup Matches view despite a forms-oriented source name. `5816:11851` is partial Overview despite a Matches name. `5857:26924` is Notes despite a Whiteboards name. Keep these corrections in documentation and visual-QA adapters; never put Figma IDs or source naming quirks in production domain logic.

## Explicitly deferred or reference-only

| Area | Evidence and decision |
| --- | --- |
| Collection and capture | Collection controls, auto/teleop input, submission, QR scanning, `.lovat` ingestion and device-to-device database sharing are excluded by scope. Form configuration and existing response review remain in Dashboard. |
| MDEF and Analysis Studio | Excluded. Fixed, season-versioned metric descriptors may support current pages; no language, editor, user script execution or studio routes. |
| Legacy welcome/login/onboarding | `5494:5497` through the older welcome/join cluster are legacy references; the current frames above and [proposed flow](pages/auth-and-onboarding.md) supersede them. Provider-native integration and unified Welcome composition remain review gates. |
| Standalone events browser/details | `5494:7195`, `5494:6517` are legacy. Current event selection in Settings is included. |
| Scouter detail and management | `5494:7311`, `5494:7222`, `5494:7323` are legacy references; current Schedule/Scouters/Responses above are included. Standalone scouter detail, creation/archive/delete and QR ingestion remain deferred. Roster row may reuse Responses filtering as proposed interaction. |
| Old picklists/reports/predictors | `5494:6379`, `5494:6426`, `5494:6755`, `5494:6845`, `5494:5365`, `5494:5454`, `5834:4847`, `5834:4959` are not the authority for new page behavior. |
| Sessions settings screen | Backend registration/revocation is included. A new Sessions page is deferred until designed. |
| Strategy result evaluation | Current Match Plans, Predictor, Alliance Viewer and Predicted Rankings designs above are included. Standalone predicted-versus-actual evaluation (D-20), new recommendation/analysis destinations and live collaboration remain deferred. Quick Whiteboard reuses current editor. |
| Playoff bracket | The in-progress state does not define a complete interactive bracket. Preserve the designed unavailable/pending state. |
| Tablet and desktop | Shared state/contracts and platform seams are included. Dedicated medium/large layouts require a later design pass. |

## Necessary interaction details versus new pages

The specification adds behavior for validation, saving, expired sessions, screen reader labels, keyboard avoidance, offline drafts and conflicts. These are required states within a designed page. Prefer existing Magnolia banners/dialogs rather than adding new navigation destinations. New tool destinations, analytics workspaces and new capture flows require design work and a separate scope decision.

Known design gaps are recorded with concrete defaults in [open decisions](decisions/open-questions.md), including export job feedback (primary action now designed), whiteboard phase/save context, source-scope meaning, and picklist scoring. The mock's sample numbers and repeated placeholder labels must never be used to infer hidden algorithms.

## Role labels and read-only variants

Use Admin and Member throughout the implemented UI. Existing frames may say Scouting Lead, Lead or Analyst; those source labels map to the new product roles without changing frame IDs. The [role policy](architecture/auth-and-permissions.md#roles-and-capability-policy) takes precedence over editing controls shown in a member context. Members reuse the designed form, picklist and strategy reader compositions; removing unauthorized controls and adding existing read-only/denied states does not authorize a new page family.

## Current review snapshot

The December 3 inventory contains 257 top-level phone-sized or larger frames, including old Collection/desktop references; this is not 257 current Dashboard pages. The [design tracker](https://docs.google.com/spreadsheets/d/1A27vITFqNVIJSTs6LnD679XLN5hZYRMtk9t26Ms54vE/edit) records the last reviewed status as 69 ready for peer review, four in progress, seven not started (80 active phone tasks; none formally finalized). Ready for review is not formal approval. Strategy D-76–79, D-19, D-82–83 and Scouting D-24/25/27/28 have current evidence, D-63 Export has its primary action. D-65 unified login remains in progress but its proposed provider-based interaction is specified. Remaining in-progress D-02 search results, D-04 no-event Home, D-09 bracket and D-65; not-started D-05/06 event browser/details, D-20 result evaluation, D-26 scouter detail, D-29 QR, D-46 separate form-wide analytics, D-84 Sessions. Preserve these boundaries: ordinary Magnolia loading/error/empty/no-event/reader states and reusable filter interactions are allowed inside current routes, not permission to add an undesigned destination. First full mobile draft can cover the current designs while these gaps are resolved. LVT-398 remains its explicitly scoped mock milestone; this spec is not an automatic ticket expansion.
