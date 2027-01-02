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

## Dashboard sign-in on staging

The original rehearsal remains isolated. A separate opt-in enables Dashboard access for synthetic accounts only. Use an isolated staging database, never a production clone with real permissions. Enable the App API, configure CORS_ALLOWED_ORIGINS with the exact HTTPS Dashboard origins, and set LOVAT_AUTH_DASHBOARD=1 alongside LOVAT_AUTH_PILOT=1. The client only accepts https://lovat-server-staging.up.railway.app as its API origin.

- Configure PILOT_GOOGLE_CLIENT_ID and PILOT_GOOGLE_CLIENT_SECRET with the sandbox web OAuth application. Register /api/auth/callback/google on the staging API.
- Configure PILOT_APPLE_CLIENT_ID with the Services ID and PILOT_APPLE_CLIENT_SECRET with its signed client secret. Register /api/auth/callback/apple on the staging API and rotate the secret before expiry.
- Start with a staged and verified synthetic account linked to a matching legacy User. Set its verified test email on both records. For Google or Apple, pre-provision the AuthAccount for the verified provider subject on that same AuthUser. For email, provision a Better Auth credential using the library password hasher and AuthUser ID as the credential account ID. Never reuse real passwords. The import tool alone does not add these methods.
- Build Expo with EXPO_PUBLIC_LOVAT_AUTH_DASHBOARD=1 and EXPO_PUBLIC_LOVAT_API_BASE pointing at staging. For Expo web, set EXPO_PUBLIC_LOVAT_BROWSER_AUTH_ORIGIN to the exact HTTPS Dashboard origin without a trailing slash, disable EXPO_PUBLIC_LOVAT_BROWSER_PREVIEW and include that origin in CORS_ALLOWED_ORIGINS. Build Svelte with LOVAT_AUTH_DASHBOARD=1 and LOVAT_API_BASE pointing at staging. Do not expose server secrets in client builds.
- Test each method, cancellation and logout on a fresh build. Verify the same profile, workspace and team permissions. Check that an unknown provider account using the same email cannot sign in. The pilot uses memory-only five-minute sessions. Reloading the app requires fresh authentication. Existing Auth0 builds remain available separately.

Run `node test/browser-login-pilot.mjs` from `apps/dashboard/mobile` with the pinned Playwright Chromium installed to check the login screen against intercepted responses. This check does not require provider secrets or contact staging.

Disable both Dashboard client flags and the server Dashboard flag to retire the trial. The original enrollment route has no Dashboard exchange capability. No permanent account cutover is performed.
