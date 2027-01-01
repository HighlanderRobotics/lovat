# Google account linking

Lovat continues to use the Auth0 subject as the stable account ID. Google
sign-in can return a different Auth0 subject for an email that already has an
email/password account. A duplicate email never authenticates the original
account and must not automatically merge it.

## User flow

On a supported deployment, open Dashboard Settings → **Link Google account**.
The hosted form also lives at `/v1/account-link/google` on that deployment's API
origin. Sign in with the original email/password, then with the same verified
Google email, and explicitly confirm. Both sign-ins are fresh Auth0 authorization
code flows with PKCE and nonce verification. Auth0 links the Google identity to
the original password identity; the original Lovat user ID remains the primary
subject. No team membership, reports, preferences, picklists, keys, or database
records are transferred. Sign out of Dashboard, then sign in with Google again.

If an independently provisioned Google account already owns legacy or v2 Lovat
data, linking refuses rather than silently merging or discarding that data.
Users should continue to sign in with their original provider until their
individual case is resolved. Duplicate-email sign-in returns an actionable
conflict, not an unknown error.

## Rollout

Disabled by default. This requires a **dedicated Auth0 public SPA application**,
not a new management machine-to-machine credential:

1. Create a Single Page Application named Lovat Account Linking. Use Authorization
   Code with PKCE, token endpoint authentication method None, RS256, no implicit
   or password grant. Enable the existing password database and Google social
   connections for this client. Keep all existing Dashboard Auth0 applications
   and connections unchanged.
2. Set the exact Allowed Callback URL to
   `https://<api-host>/v1/account-link/google/callback`. For production this is
   `https://api.lovat.app/v1/account-link/google/callback`. Do not use wildcard
   callback URLs.
3. The primary sign-in requests the Auth0 Management API audience
   `https://<tenant>/api/v2/` and the user-scoped
   `update:current_user_identities` permission. Verify this permission is
   supported for the dedicated public client on the tenant's plan; **do not grant
   `update:users` or other account-wide permissions**. See
   [Auth0 user-initiated linking](https://auth0.com/docs/manage-users/user-accounts/user-account-linking/user-initiated-account-linking-client-side-implementation).
4. Configure the API with `LOVAT_ACCOUNT_LINK_ENABLED=1`,
   `LOVAT_ACCOUNT_LINK_CLIENT_ID`, `LOVAT_ACCOUNT_LINK_BASE_URL` (exact HTTPS
   origin), a fresh `LOVAT_ACCOUNT_LINK_STATE_KEY` (32 random bytes encoded as
   base64url), and optionally `LOVAT_ACCOUNT_LINK_DATABASE_CONNECTION` (defaults
   to Username-Password-Authentication). Store the key only as a secret on the
   API. The key encrypts short-lived OAuth state and credentials in Redis. No
   client secrets or user tokens are embedded in Dashboard.
5. Validate with a dedicated test tenant and synthetic users before production:
   sign in to an existing password account, link a verified Google identity
   through the entire flow, sign out and back in with Google, and compare the
   exact Lovat user ID, profile, team and role. Confirm wrong-email, unverified,
   separately provisioned, cancelled, and replay attempts do not link. Existing
   Google-only accounts must continue signing in. Confirm both desktop and
   mobile settings appear only when enabled. Do not run a real link against the
   shared live tenant until the release is approved.

**Important:** Current Lovat staging uses the production Auth0 tenant. Auth0
links are tenant-global even when the Lovat database is isolated, so linking is
explicitly disabled on staging for that tenant. Use a separate test tenant and
synthetic records to exercise real OAuth, or keep using the included mock
provider tests. Do not copy production identities to a test tenant or grant
account-management rights to test clients.

The API verifies fresh signed ID tokens for the exact tenant, dedicated client
ID, nonce, authentication time, and both identities. The final request requires
a same-origin form submission and atomically consumed, browser-bound,
encrypted state. The primary management token is checked for the original
subject, audience, client ID and user scope, then used with the freshly
authenticated secondary ID token. Auth0 never receives a raw client-selected
user ID to merge. No automatic linking by email or privileged management token
is used. Each one-use state expires in five minutes; the primary authentication must be less than ten minutes old at confirmation. No bearer or ID tokens are placed in URLs or logs.
