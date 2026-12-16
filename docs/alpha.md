# Lovat alpha integration branch

Alpha is an integration branch, not a deployed environment or release. Existing
Railway production is unchanged. Tauri staging follows `beta`, and its
companion API continues to follow `jackshim/lvt-243-dashboard-api`.
Do not repoint either running service at alpha.

| Component | Alpha path | Source |
| --- | --- | --- |
| Desktop/web Dashboard | `apps/dashboard/desktop` | Svelte/Tauri and desktop Home from `879dd1e8` |
| Mobile Dashboard | `apps/dashboard/mobile` | Expo/React Native from the same layout branch |
| Implemented API | `apps/api` | Staging companion Bun/Elysia API, `d216c4a6` |
| Worker and shared schema | `apps/worker`, `packages/db` | Same companion API lineage, reconciled with newer main retry and provider fixes |
| Collection | `apps/collection` | Magnolia UI and binocular startup from `b6e4ee8b`, retaining main's Expo dependency fixes |

The legacy Flutter Dashboard and Server remain present for existing releases
and rollback. The local Elysia scaffold is not part of this branch. The
implemented API does not imply all 129 proposed v2 operations are complete;
see [its implementation inventory](rewrite/implementation-status.json).

## Isolated alpha testing

Build the frontend clients against an explicitly chosen alpha API origin:
desktop/web uses `LOVAT_API_BASE` (also set `LOVAT_WEBSITE_URL`), mobile Dashboard
uses `EXPO_PUBLIC_LOVAT_API_BASE`, and Collection uses `EXPO_PUBLIC_API_URL`.
Use the existing session/client configuration guidance in each app. Do not
reuse staging or production data or credentials for write verification. Existing
app defaults and release workflows are not authorization to ship alpha.

Run the API checks on disposable PostgreSQL/Redis; the API workflow uses only
local CI service containers. Do not run alpha schema migrations against staging
or production. No release signing, TestFlight upload, or Railway changes are
part of branch assembly.
