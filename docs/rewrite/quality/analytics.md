# PostHog analytics and operational observability

Status: proposed instrumentation contract. Product analytics explains which designed workflows people use and where they encounter friction. Operational monitoring establishes latency, reliability and security behavior. Neither channel receives private scouting content. This document implements CORE-009 and the page-specific event requirements; it does not claim an existing PostHog project has been configured.

## Central adapter and identity

Expose a typed `Analytics` interface to feature code. One versioned registry owns event names, allowed properties, emitter, consent/sampling policy and retention class. Components call intent/view methods; API services publish committed outcomes through the existing durable outbox. Do not import PostHog directly in each screen or create a second database write on a cache-hit read path. Validate and sanitize **before** events enter persistent queues and again before transport.

After authenticated bootstrap, identify the person using Lovat's stable internal `userId` as PostHog `distinct_id`. This is intentional user-level analytics, not anonymous-only reporting. Server outcomes use the same ID. Do not identify by name, email, team number, scouter attribution, device ID, a shared literal or a URL parameter. An offline restored session may reuse its last verified internal identity only within the authorization lease. Initial pre-auth lifecycle events use a fresh SDK anonymous identity and contain no account data. PostHog supports stable identification and resetting identity on logout; see [identification guidance](https://posthog.com/docs/getting-started/identify-users) and the [JavaScript SDK](https://posthog.com/docs/libraries/js).

On logout, stop capture for the old partition, discard its unsent product events, reset the SDK, and clear registered person/workspace context before another account starts. Direct account switch follows the same boundary before identifying the replacement. Never retry one user's queued event under the next user's identity. Reset also affects SDK consent state, so restore the applicable explicit preference afterward; do not treat reset as consent. Persist privacy preferences separately from transient analytics identity. [SDK reset reference](https://posthog.com/docs/references/posthog-js)

Allow only minimal person properties: app environment, first-seen application version and optionally current coarse role/platform. Role changes must update the person property; historical events retain their event-time role. Workspace-level analysis may use the authenticated owning `workspaceId` as an approved group ID, without workspace names, source-membership lists or team rosters. Membership in a PostHog group never grants application access. Person deletion follows the account-deletion/retention workflow, including queued events; analytics is not the authoritative user directory.

## Capture defaults and payload boundary

Disable interaction autocapture, automatic pageviews/pageleaves, clipboard capture, automatic exception payloads, session replay and heatmap capture by default. These are separate SDK features; disabling interaction autocapture alone does not disable navigation capture. Configure the pinned SDK explicitly and verify actual outbound payloads. [PostHog autocapture controls](https://posthog.com/docs/product-analytics/autocapture)

Manual `screen_viewed` uses a route template and enumerated screen name, never the live URL, query string, document title or navigation-state object. Strip SDK-added URL/referrer/initial-URL properties in the transport sanitizer. Keep only the reviewed SDK protocol identifiers needed for ingestion; an SDK upgrade that adds automatic properties must pass the same privacy fixtures. Do not enable IP-derived location enrichment or send application-provided IP/location properties; vendor transport necessarily receives connection metadata, which must be handled by project retention/configuration rather than a misleading client-side anonymity claim.

| Allowed common property | Constraint |
| --- | --- |
| `event_version`, `app_version`, `environment`, `platform` | Registry/build values; platform enum `ios`, `android`, `web`, `desktop`; no device serial/model fingerprint |
| `screen_name`, `route_template`, `navigation_source` | Registered enums/templates without resource IDs or query content |
| `role`, `data_state`, `connectivity`, `cache_state` | Coarse enums, not arbitrary server strings |
| `duration_bucket`, `item_count`, `changed_count`, `question_count` | Bounded integers or defined buckets; no raw metric scores/ranked lists |
| `operation_id`, `outcome`, `error_code`, `request_id` | Registered operation/problem codes; safe `X-Request-Id` correlation only, never credentials or full error objects |
| `event_id`, `action_id`, `navigation_id` | Random correlation IDs generated for telemetry lifecycle; never an idempotency key, session binding or auth token |

Per-event properties may add approved enums such as target kind, question kind, renderer kind, official/derived ranking mode, or weighted/manual mode. An immutable **public** template ID/version and public metric-registry ID are allowed where the corresponding event requires them. Private form/report/board/picklist IDs, exact data revision tokens, selected team lists, opponent strategy, scores, source workspace lists, search text, labels, notes, question answers, filenames, contact messages, email addresses, API keys, media URLs, canvas points and strokes are excluded. A property called `metadata` or `context` is not an escape hatch. Reject unknown keys; cap strings and arrays. Use `revision_changed:boolean` rather than transmitting private revision tokens.

## Consolidated event catalog

**C** means client intent/view/local state; **S** means server-confirmed result emitted after commit. Names below are canonical. Every row's additional properties are enums/counts from the registry, not copies of the resource body.

| Area / requirement | Events | Emitter and allowed additional context |
| --- | --- | --- |
| Shell; SHELL-001–008 | `app_started`, `app_ready`, `app_resumed`, `screen_viewed`, `session_restore_failed` | C; cold/warm start, route template, duration bucket, safe failure code |
| Home/events | `home_viewed`, `home_search_opened`, `schedule_viewed`, `schedule_filter_changed`, `rankings_mode_changed`, `alliances_viewed`, `event_team_opened`, `event_match_opened` | C; filter enum, mode, availability, navigation source; no search/subject ID |
| Team Lookup | `team_viewed`, `team_tab_changed`, `team_source_changed`, `team_metric_opened`, `team_breakdown_opened`, `team_observation_opened`, `team_match_opened` | C; tab/source **kind**, renderer, public metric ID where allowed; no source membership |
| Team favorite | `team_favorite_changed` | S; desired boolean and outcome; local intent is separate |
| Match/report views | `match_viewed`, `match_alliance_changed`, `match_prediction_scenario_changed`, `match_reports_expanded`, `report_viewed`, `report_tab_changed` | C; alliance/scenario enum, tab, result availability, expanded count |
| Report mutation | `report_flag_changed`, `report_note_correction_submitted` | S; desired flag/correction kind and outcome; the historical “submitted” event name still means committed acceptance |
| Forms views; FRM-006–016 | `form_template_selected`, `form_question_previewed`, `form_response_opened` | C; public template ID/version, target/question kind, answer-type counts; no answer values |
| Forms writes; FRM-007–017 | `form_created`, `form_definition_saved`, `form_assignments_saved`, `form_settings_saved`, `form_template_published`, `form_deleted` | S; scratch/template source, target kind, change kind/count, assignment mode/source |
| Forms export | `form_export_requested` | S; format, scope/grain category; count one accepted job |
| Picklists; PICK-001–014 | `picklist_created`, `picklist_weights_saved`, `picklist_mode_changed`, `picklist_reordered`, `picklist_shared`, `picklist_duplicated`, `picklist_export_requested`, `picklist_deleted` | S; mode, metric/team counts, sharing outcome; no weights, order, team list or scores |
| Picklist inspection | `picklist_team_viewed` | C; navigation source and availability only |
| Strategy; STR-001–014 | `strategy_plan_opened`, `strategy_alliance_changed`, `strategy_scenario_selected`, `whiteboard_opened`, `whiteboard_conflict` | C; phase/scenario/alliance enums, safe conflict code; no match/board geometry or private plan ID |
| Strategy persistence | `whiteboard_saved`, `strategy_note_saved` | S; board/note kind, bounded object count, outcome; no strokes, coordinates or text |
| Settings; SET-001–018 | `preferences_saved`, `workspace_email_change_requested`, `members_promoted`, `member_removed`, `profile_updated`, `api_key_created`, `api_keys_revoked`, `contact_submitted` | S; setting category, affected count, action/result; no email/name/key/message/member list |
| Shared export lifecycle | `export_requested`, `export_ready` | S; resource kind, format, grain and result. Forms/Picklist accepted-job events replace generic `export_requested` for that same action; `export_ready` is common completion. |
| Shared pending/error lifecycle | `action_intended`, `mutation_queued`, `mutation_failed`, `mutation_conflict`, `draft_recovered` | C; operation ID, local/remote outcome, safe error/request ID and retry count; no payload |

`screen_viewed` is the sole page-impression denominator. Page-specific `*_viewed` events describe feature entry and must not be summed with it as additional pageviews. Emit once per navigation identity, not per component render, tab rehydration or cache refresh. Foreground resume has its own event and is not a new page impression unless navigation changes. Capture no per-keystroke, per-pointer-point or per-animation-frame event.

## Outcomes, deduplication, and offline delivery

A tap may emit `action_intended`; a durable local queue insertion may emit `mutation_queued`. Neither means success. The authoritative success event comes once from the server mutation's committed domain/outbox identity. The client must not emit the same success event after receiving the response. Replaying an idempotent request reuses the original result and produces no second success event. Outbox delivery is at least once: carry a stable telemetry event ID into the ingestion deduplication field and verify duplicate delivery behavior for the pinned SDK/service. Compute conversion from unique action/event identities, not raw retry counts.

Error events contain normalized codes and a safe request ID; request IDs are join keys for restricted diagnostics, never public dashboard dimensions. The worker's telemetry record contains only the allowlisted envelope. Do not copy the mutation body into an outbox “analytics payload.” An analytics outage cannot roll back an accepted application write, block login/rendering, prolong an API response, or authorize a feature.

Use one bounded client telemetry queue, partitioned by verified identity/environment, separate from the business outbox. Initial limits: **500 events, 1 MiB, and 24 hours**, whichever is reached first. Preserve event-time identity/timestamp and random event ID. Drop expired/oldest low-priority product events with a noncontent dropped-count metric; never evict business drafts to retain telemetry. Batch foreground/background flush attempts with bounded backoff and no blocking shutdown wait. An offline app must work when every PostHog request fails. Server telemetry delivery is bounded separately; after its retention limit, retain counters rather than user-content payloads.

Product-event sampling is explicit by event/version. Start with unsampled, low-volume defined outcomes and apply stable session-based sampling to high-volume views only if volume requires it; include the sampling probability in analysis. Do not silently compare sampled views with unsampled outcomes as raw counts. Operational errors/latency histograms use the separate monitoring pipeline.

## Replay, dashboards, and verification

Replay remains off for this release. A later opt-in diagnostic experiment requires explicit session consent, expiry and a narrow route allowlist. Mask all input **and** rendered text before transport; block report/notes/key/contact areas, images and whiteboards entirely, disable canvas/network-body/header/console capture, and sanitize route URLs. Text masking alone does not protect canvas geometry or URL content. Verify browser/webview support and actual recorded artifacts before enabling any cohort. [PostHog replay privacy controls](https://posthog.com/docs/session-replay/privacy)

Build product dashboards for usable startup, feature entry → meaningful action → accepted result, offline draft recovery/conflicts, form creation/assignment completion workflows, and export request → completion. Compare platform, app version, role, connectivity and cache cohorts; do not reveal team strategy through cohort labels. A dropped-event count and schema-rejection count make instrumentation failure visible.

Operational telemetry measures unsampled request-duration histograms by operation/status/cache state, SQL/pool wait, authorization availability, Redis failures, outbox lag, job age/failure, invalidation delay, cold starts and native startup/frame timing. Use bounded labels; user/resource/request IDs belong only in restricted traces/logs. Enforce redaction at ingress and exporters. Assess the under-50-ms warm-read p90 from this pipeline with p95/p99/errors alongside it, not from sampled product events.

Acceptance fixtures inspect outbound traffic containing planted private strings in notes, names, URLs, form labels, contact text, media, API-key dialogs and board strokes; none may leave through analytics. Test account switch/logout, offline queue expiry, SDK upgrade defaults, duplicate delivery, mutation replay and denied capture. Verify blocking PostHog causes no page/API correctness failure. These checks accompany [the complete verification gates](testing.md); a live chart showing events is insufficient privacy or identity evidence.
