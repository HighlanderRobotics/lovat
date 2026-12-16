# @lovat/api-client

The TypeScript client for `/v2/app` uses the operation registry from
[`@lovat/contracts`](../contracts). The package exports `createApiClient`,
`ApiClientError`, and types for options and responses.

```ts
const api = createApiClient({
  baseUrl: "https://api.lovat.app",
  authenticate: async (kind, signal) => ({
    accessToken: await getAccessToken(signal),
    session: kind === "session" ? getDashboardSession() : undefined,
  }),
});
const result = await api.eventsMatches({
  params: { eventId },
  query: { level: "qualification", sourceWorkspaceIds },
  ifNoneMatch: previousETag,
});
if (result.ok) renderMatches(result.body.data);
```

Callers provide an idempotency key for each mutation and reuse the same key
on retry. Conditional reads return a 304 result with no body. HTTP and invalid
response failures throw `ApiClientError`. Network errors and aborts retain
the fetch error. Authentication and token renewal are supplied by the caller.
The transport refuses redirects so credentials only go to the configured API.

Build Contracts first. Run `npm ci`, `npm run build`, `npm test`, and
`npm run generate:check` from this package. Commit the regenerated method
definitions when adding or renaming operations.
