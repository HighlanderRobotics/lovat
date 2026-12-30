# Custom forms

Open **Custom forms** from Collection home. Published forms appear for eligible
scouters. Team forms use the cached event roster; match forms use the cached match
schedule and show assignment suggestions.

Submit first saves the complete original response in a durable two-generation
device file journal. Only its small pointer lives in AsyncStorage. Incomplete
uploads and retries survive restart. Photos upload individually, using a
content-addressed key scoped to team, scout, form, response and question slot.
Upload acknowledgements are checkpointed; after reconnect only missing photos
are sent. The final response contains references, not image data, and only a
matching final acknowledgement removes the local copy. A missing remote object
causes the checkpoint to reset. Older inline pending responses retain their
original body so pre-upgrade idempotency receipts still match.

Photos have a per-file limit of 675 KB (compressed JPEG) to fit the API's 1 MiB
request limit. There is no cumulative 512 KiB or 1,000-response cap on a form.
Responses are separate rows; the 512 KiB cap applies to definitions only.
Photos live in a private S3-compatible bucket, not in response JSON. Dashboard
reads one photo at a time through the authorized API; staged, voided or other
teams' photos are not readable. Never make the bucket public.

## Deployment

Create separate private buckets for staging and production and configure the
API's FORM_PHOTOS_* variables (see apps/api/.env.example). Apply the
20261230120000_separate_form_responses migration before deploying the new API.
Deploy matching Dashboard and Collection builds. No bucket credentials belong
in clients. The migration moves existing response rows and removes historical
embedded response copies without changing revisions or existing receipt hashes.
Existing inline photos remain readable until backfilled. With a verified
DATABASE_URL and bucket configuration, run from apps/api:

```sh
bun tools/backfill-form-photos.ts --team=8033
bun tools/backfill-form-photos.ts --team=8033 --apply
```

The first command is read-only; the second uploads and replaces existing inline
photos with bucket references. Repeat for each affected team. Use the same
bucket for every API replica in an environment. No object is automatically
deleted on form deletion/voiding; access is revoked immediately. Review
unreferenced staged objects and establish an explicit retention policy before
enabling automatic cleanup (never expire referenced objects).
