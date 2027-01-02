# Dashboard account rehearsal

This opt-in test runs in the replacement API on staging. It verifies that a fresh Auth0 sign-in creates a short-lived Better Auth session for an existing staged identity. That session grants no Dashboard, API key, team or Collection access. Existing clients keep using their current sign-in.

## Isolate the test

Use a sandbox Auth0 tenant and a disposable database with synthetic accounts. Do not change the API's normal AUTH0_ISSUER or audience. Register a confidential web application in the sandbox with one allowed callback at `<BETTER_AUTH_URL>/api/auth/callback/auth0`. Enable the desired test connection. Keep sign-up disabled.

| Server setting | Value |
| --- | --- |
| RAILWAY_ENVIRONMENT_NAME | staging |
| BETTER_AUTH_URL | Public HTTPS origin of the sandbox API, no path or trailing slash |
| BETTER_AUTH_SECRET | Independently generated high-entropy server secret of at least 32 characters |
| AUTH0_PILOT_ISSUER | Sandbox issuer with trailing slash |
| AUTH0_PILOT_CLIENT_ID and AUTH0_PILOT_CLIENT_SECRET | Sandbox web application credentials |
| LOVAT_AUTH_PILOT | Set to 1 only after setup |

## Run the check

1. Apply the database migrations. Seed an AppIdentity with the exact sandbox issuer, primary subject and verified test email. Keep existing production identities out of the rehearsal.
2. Follow the [staging tool guide](../../packages/db/tools/stage-auth0.md). In the tool process alone, set AUTH0_ISSUER equal to AUTH0_PILOT_ISSUER. Check the dry run, stage the test account, and confirm a repeat finds it already staged.
3. Enable the pilot. Open `/api/auth/pilot` directly on the sandbox API. Sign in with the staged account. Expect the confirmation screen and one AuthSession. AppSession, workspace membership and authSwitchedAt must remain unchanged.
4. End the test session and revisit `/api/auth/confirmed`. Expect HTTP 401. Repeat with a different unlinked subject. It must receive no session even if it has the same email.
5. Disable LOVAT_AUTH_PILOT and restart the service. Verify pilot routes are unavailable and regular Dashboard sign-in still works. Dispose of the test database and credentials.

## Automated checks

The API test suite checks the environment, route allowlist, rate limiter, and identity mapping. With LOVAT_DB_TEST=1 and a disposable migrated PostgreSQL database, the integration suite exercises signed fixture tokens, the OAuth redirect, cookies and sign-out. Live tenant checks remain separate.
