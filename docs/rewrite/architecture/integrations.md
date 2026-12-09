# Source adapters and background work

## Read models do not call providers

The Dashboard uses authorized Lovat projections. External competition services are synchronized by background adapters, not contacted from each team or match request. Preserve each field's origin, source timestamp, ingestion time, season, provider record key and adapter/schema version. Keep official results, provider estimates, scouting observations and user strategy in separate domains even when one page presents them together.

The repository already separates server and worker responsibilities; extend the existing worker boundary where practical rather than create a microservice for every provider. [Current architecture](../../architecture.md), [worker package](../../../apps/worker/package.json)

| Source/work | Responsibility | Failure behavior |
| --- | --- | --- |
| Lovat reports/events | Read existing accepted report records and canonical event/action projections; preserve source workspace, author and original identity | Missing reports remain missing; no invented zero-valued robot performance |
| Lovat forms | Versioned definitions, eligible responses, correction/void overlays and reusable aggregate projections | Incompatible question versions remain separate; do not reinterpret historical answers |
| TBA | Official competition team/event/match/ranking/alliance information and provider-supplied OPR where available | Preserve last successful snapshot and mark stale; provider outage cannot prevent reading private notes |
| Statbotics | Provider-supplied EPA/prediction-related values with source/model timestamp and scope | Unavailable estimate is null/unavailable, not zero and not a substitute official score |
| Match13 | Versioned optional adapter for the metric fields actually licensed/available and defined in the season descriptor | Capability stays unavailable until contract, provenance and permitted use are verified |
| Team history text | Precomputed, cached short overview tied to cited public sources and a source revision | Omit unsupported text; never generate on a page GET or imply uncited invented team achievements |
| Rankings/picklist/prediction materialization | Deterministic versioned computation from an explicit authorized input snapshot | Retain prior labeled-stale result or return pending; do not mix input revisions |
| Media previews and exports | Derived thumbnail/CSV jobs against immutable authorized input | Original content remains valid when preview work fails; job errors are explicit |

CSV import, manual `.lovat` upload, QR capture and nearby database exchange are future intake work and intentionally have no new route or UI in this phase. Existing Collection/server ingestion remains compatible; this specification does not rework its protocol.

## Adapter contract

An adapter declares source name, supported seasons/resources, external key mapping, schema version, request budget, credentials owner, refresh policy and attribution. It returns validated records plus a checkpoint and source freshness. Unknown/changed provider fields are rejected or quarantined with a safe alert, not silently mapped to an unrelated metric. External ID mapping is explicit; team number is not a universal primary key for private workspace data.

Use bulk event-level endpoints when the provider supports them; do not create one request per UI row. Conditional provider requests and rate/backoff behavior follow that provider's verified contract. The implementation spike must record current endpoint documentation, license/terms, quota and sample schemas before enabling each adapter. This draft does not invent a Match13 endpoint or assume identical provider semantics.

Scheduled jobs use a unique `(source,resource,event,season,checkpoint)` key, bounded concurrency and jitter. Respect Retry-After and distinguish retryable transport/throttle errors from invalid credentials/schema changes. Persist a checkpoint only after the matching batch transaction commits; crash retries cannot duplicate reports or erase corrections. Provider corrections can revise official snapshots while retaining a minimal provenance trail.

During an active event, prioritize schedules/results/rankings and use a configurable cadence informed by provider quota and observed update intervals. Outside active events, reduce refresh frequency. A client refresh can request revalidation of an existing projection, but must not fan out unrestricted upstream requests. Authenticated traffic volume is not a provider polling schedule.

## Metric computation boundaries

Each shipped metric descriptor specifies ID, label, unit, value type, source, supported season/build scope, aggregation grain, report reconciliation rule, minimum sample count, missing-value policy, direction, numeric precision and computation version. Definitions are reviewed application code/configuration. No metric language, evaluation engine or user executable code is included.

Raw Lovat points use the eligible raw observations and declared season scoring. Adjusted Lovat points require an explicitly versioned adjustment formula; until that formula and its calibration are approved, return unavailable rather than label raw points “adjusted”. OPR/EPA retain provider meanings and cannot be summed into a “combined strength” without a reviewed algorithm. Team metrics do not average alliance totals and call them individual robot points.

Report-level aggregates must resolve duplicate observations deliberately: preserve originals, apply the declared eligible/reliability policy, produce one robot-match value where required, then aggregate matches with the declared weighting. Form responses remain individually addressable; answered-response denominator and match denominator are different concepts. All of these rules are test fixtures in the domain package and appear in detail-view provenance.

## Operational isolation

Provider credentials, AI credentials and object-storage signing keys stay server-side. Logs contain source/job/checkpoint IDs and safe error codes, not raw private response payloads. Worker jobs revalidate authorization before generating/sharing private exports and invalidate derived caches after committed input changes. Failures alert by source/stage and do not become fabricated user-facing data.

Add per-source freshness/last-success/error instrumentation and a dead-letter recovery procedure. An operator can replay a failed bounded job from its checkpoint without re-running all seasons or flushing all caches. No new operator console page is part of this design scope.

Strategy forecast services share the scheduled match model, participant/build identity, metric descriptors and source resolution. Qualification forecasts preserve completed official outcomes and use only reviewed season ranking rules for remaining matches; unsupported seasons or insufficient observations stay unavailable. Model jobs use synchronized provider facts, not provider requests from page handlers. Standard scouting coverage refreshes on accepted report, schedule/shift/roster revision and finalized-match grace deadlines; preserve unknown states where source timestamps/history are absent.
