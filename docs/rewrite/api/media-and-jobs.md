# Authorized media and export jobs

These are supporting resources for designed pages, not new media-library or job-management pages. They inherit [API conventions](conventions.md), use the caller's active workspace/source policy, and never accept arbitrary external URLs or filesystem paths. Exports are background work and excluded from the ordinary under-50 ms read-completion objective; job acceptance/status are measured separately.

## Schemas

`ExportScope` contains `season`, `eventIds` (1–20 unique), `sourceWorkspaceIds` (1–50 unique authorized resolved IDs), optional `teamIds` (up to 256), and an immutable input revision. `ExportJob` contains `exportId`, `kind`, `status:queued|running|succeeded|failed|expired`, `createdAt`, `updatedAt`, `expiresAt|null`, `progress:{stage,completed,total|null}`, `rowCount|null`, `byteCount|null`, `filename|null`, `errorCode|null`, and `downloadAvailable`. These snapshot arrays are not saved preference rules: resolve `teamSourceRule` and `tournamentSourceRule` before creating the job, then freeze the accepted IDs. An empty or over-limit resolved scope returns `422 invalid_scope`; never omit, truncate or widen it to make an export fit. Keep resource IDs/scope in internal job records; status responses expose only authorized useful metadata.

All export-creation operations, including Forms and Picklists, return `202 {exportId,status:"queued",statusUrl}` where `statusUrl` is the relative `/v2/app/exports/{exportId}`. Persist job input scope, source policy revision, resource/config revision and data snapshot before workers start. Do not change the meaning of a running export as new reports arrive. Creation policy is resource-specific: general workspace data export is admin-only; Forms/Picklists exports require an authorized resource reader with `exports:create`, including eligible members. These resource export POSTs are read-derived work: they do not mutate forms, lists, weights or visibility, and the member cannot substitute a different resource/scope. This capability never grants general export permission or a broader data scope. Download revalidates the exact accepted creation policy and current source grants.

### media.get

**Route:** `GET /v2/app/media/{mediaId}`

Query `variant:thumbnail|display|original` defaults to display. Authenticated source/resource reader. Return `200 {mediaId,variant,url,expiresAt,contentType,width|null,height|null,byteCount,contentHash}` with `Cache-Control:private,no-store` because the signed URL is short-lived. The link expires in at most 60 seconds initially. Missing/inaccessible/quarantined object returns generic `404`; unsupported variant returns `422`. Never redirect to a client-supplied host.

Permission is checked against the referencing form response/report/plan, not just possession of a media ID. Cached file content stays partitioned by user/workspace and content hash and is removed on source revocation. Public avatars may use a separate public delivery cache only if they truly contain public data. Image decoding failures show a placeholder. Sanitize server-generated SVG and serve active/untrusted formats as downloads or reject them; a filename extension is not MIME validation. No upload/capture endpoint is added by this phase.

**Tests:** two-workspace/source access, URL expiry, revoked access before link issuance, invalid variants, content-type enforcement and no signed URLs in logs/analytics. Signed links remain usable until their short expiry once issued; do not claim instantaneous revocation of an already distributed URL.

### exports.create

**Route:** `POST /v2/app/exports`

Body `{granularity:"report"|"team"|"team_match",format:"csv",scope:ExportScope}`; server binds the current allowed input revision rather than accepting an arbitrary historical database snapshot ID. Admin with `exports:create`, current online session and Idempotency-Key. Return the common `202` job acknowledgement. No If-Match: this creates a new snapshot job. Maximum ten expensive export jobs/hour/workspace initially across all creation routes; one active identical export may return the existing authorized job for the same idempotent operation.

Validation rejects inaccessible sources, unsupported grain/format, cross-season event sets and an empty selected scope. Empty eligible data is valid and produces a header-only CSV with `rowCount:0`; the UI explains no matching data. A job cannot request arbitrary SQL, table names, user code or field expressions.

**CSV contract:** UTF-8 with a documented header/schema version, stable column order and RFC-style quoting/newline escaping. Report rows contain report ID/version, competition context, source/author references permitted by policy, metric values and missing flags. Team rows aggregate each metric using its declared aggregation over the snapshot, include sample counts, and do not duplicate a team per report. Team-match rows use one team/match key with explicit report-reconciliation provenance. Never sum OPR/EPA or average categorical option indices. Spreadsheet-formula prefixes in text cells are escaped as text; typed numeric cells retain valid negative numbers. No credentials or private contact email columns.

Worker reads a consistent snapshot or a materialized immutable input set, streams the output to object storage, computes hash/size and atomically marks success. It must not hold one unbounded transaction/connection for an arbitrarily large export. Set a proposed 100 MiB output limit and 10-minute job deadline, returning `export_too_large`/`export_timeout` safely rather than truncating silently. Artifacts expire after 24 hours by default and are deleted on policy revocation when appropriate.

**Tests:** exact row grain and metric math, injection-safe cells, consistent snapshot during concurrent writes, stream memory bound, failed worker retry, idempotent acceptance and no cross-source leakage.

### exports.get

**Route:** `GET /v2/app/exports/{exportId}`

The requesting principal, or any current admin of the owning workspace, may view the job while its creation policy and all input scope remain authorized. A member cannot inspect another user’s job; an admin-to-member change removes access to a previous general workspace export even when that member created it as an admin. Return `200 ExportJob` with stable status/progress revision ETag; terminal expired resources return their expired state until metadata retention ends, then `404`. Use private revalidation, never public caching. Poll at 2, 5, 10 and then 30 seconds, honor Retry-After, and stop on terminal state/background/navigation away. No endpoint polling can make a worker complete faster.

Job failure returns a successful status resource with `status:"failed"` and safe code; malformed/unavailable HTTP responses remain HTTP errors. Revoked input access suppresses download and returns `403 export_access_changed` or generic `404` according to resource visibility policy. Test transitions, status cache refresh, polling cancellation and revocation after job creation.

### exports.download

**Route:** `GET /v2/app/exports/{exportId}/download`

Reauthorize the job and its captured source scope. For succeeded/unexpired jobs return `302` to an at-most-60-second signed object URL with `Cache-Control:private,no-store`, or stream through the API when deployment policy requires immediate per-request enforcement. The selected implementation is consistent across clients. Include safe Content-Disposition filename and expected MIME/hash on the artifact; never let a user-provided name inject response headers.

`409 export_not_ready`, `410 export_expired`, `403 export_access_changed`, or `404` unavailable. The app invokes its file/share adapter after explicit user action. Re-requesting a download link is safe and does not create a new export. Test expired link renewal, filename sanitation, resume behavior where supported and authorization independent of a guessed export ID.

## Retention, delivery and telemetry

Job receipts and metadata follow [data retention](../architecture/data-model.md); content retention is separately bounded. At most safe counts, grain, duration, byte size and outcome enter telemetry. Do not upload generated content to PostHog or record its signed URL. Forms and Picklists reuse this worker/job lifecycle, reauthorization, retry and download rules with their operation-specific creation capability, input grain and permitted format. Forms may emit its explicitly defined JSON format; the generic Settings export and Picklists are CSV-only.
