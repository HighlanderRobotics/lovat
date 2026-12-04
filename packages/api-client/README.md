# @lovat/api-client

Generated typed methods for the new app API, with injected fetch and credentials.
Build `@lovat/contracts` first, then run `npm ci`, `npm run build`, `npm test`, and
`npm run generate:check`. Consume built exports as a `file:` dependency. No server
type, native secure-storage implementation, or UI framework enters this package.

`createClient({baseUrl, credentials, fetch?})` returns methods such as
`authGetBootstrap`, `preferencesGet`, and `preferencesUpdate`. Pass the original
`idempotencyKey`, canonical `ifMatch`, optional `minimumRevision`/`etag`, and
`AbortSignal` explicitly. A 304 is a distinct result without a body. Problems are
typed `ApiProblem` values; malformed and oversized responses are rejected before
application use. The transport never silently retries writes, stores credentials,
refreshes an identity, or follows redirects carrying credentials. The platform
adapter owns serialized refresh and secure storage.
