# Stage existing Dashboard identities

This offline tool prepares records for a future Better Auth OIDC bridge. It does not activate the bridge, copy passwords, create sessions, or change how users sign in. No production run is part of the migration deployment.

## Rehearsal

From packages/db, install with `npm ci` and run `node --test test/stage-auth0.test.mjs`. The test uses the embedded PostgreSQL engine in the Prisma dependency tree. Apply the schema migrations to an isolated database clone using the usual migration job. Set DATABASE_URL to that clone and AUTH0_ISSUER to the exact source tenant HTTPS origin including its trailing slash. Never put real credentials in tests or logs.

Have a tenant administrator prepare a complete reviewed JSON snapshot. The following example uses synthetic data.

```json
{
  "issuer": "https://tenant.invalid/",
  "users": [{
    "user_id": "auth0|123",
    "email": "lead@example.org",
    "email_verified": true,
    "blocked": false,
    "mfaRequired": false,
    "identities": [
      {"provider": "auth0", "user_id": "123"},
      {"provider": "google-oauth2", "user_id": "456"}
    ]
  }]
}
```

Include all linked identities. Derive mfaRequired from enrolled factors and applicable tenant policies. Unknown eligibility should stay unknown. Never fill missing evidence with false. Exclude tokens, hashes and factor secrets. Keep the snapshot encrypted at rest and feed it on stdin from a protected source.

```sh
node tools/stage-auth0.mjs < "$SNAPSHOT"
node tools/stage-auth0.mjs --stage < "$SNAPSHOT"
node tools/stage-auth0.mjs < "$SNAPSHOT"
```

The first and last commands are read-only rehearsals. The middle command stages eligible records in a single serializable transaction. It uses memory proportional to the full user population. No partial snapshots or concurrent enrollment. A database error rolls back the transaction. Recheck counts after connection failure before retrying.

| Result | Operator action |
| --- | --- |
| ready, created, staged | Reconcile the counts before and after staging. Only an exact issuer and primary subject may own the mapping. |
| switched | Leave the existing account alone. |
| legacyOnly | Complete normal v2 identity provisioning with the original login before retrying. |
| unmatched | Confirm the user belongs to this app and tenant. |
| review | Resolve missing proof, blocked status or MFA separately. |
| duplicate, linkedConflict, ownerConflict, emailConflict | Investigate the source records. Never merge or reassign by email. |

This tool reserves only the primary Auth0 provider account. Linked providers are checked for conflicting owners. Direct Google and Apple accounts require separate provider verification. A subsequent snapshot never disables existing mappings or propagates policy changes. Freeze legacy edits or reconcile changes, including blocks, links and deletions, before any pilot. Keep sign-up, recovery and login for staged accounts disabled until the server enforces migration state across all API versions and verifies current eligibility at enrollment.
