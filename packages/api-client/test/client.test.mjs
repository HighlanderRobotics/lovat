import assert from "node:assert/strict";
import test from "node:test";
import { operations } from "@lovat/contracts";
import { ApiClientError, createApiClient } from "../dist/index.js";

const now = "2026-12-06T17:00:00.000Z";
const envelope = (data) => ({
  data,
  meta: { schemaVersion: 2, generatedAt: now },
});

test("generated methods cover the registry and an anonymous call sends no credentials", async () => {
  const client = createApiClient({
    baseUrl: "https://api.example.test",
    authenticate: () =>
      assert.fail("anonymous operations never ask for credentials"),
    fetch: async (url, options) => {
      assert.equal(url.pathname, "/v2/app/auth/challenges");
      assert.equal(options.method, "POST");
      assert.equal(options.headers.get("Authorization"), null);
      assert.equal(options.headers.get("Idempotency-Key"), null);
      assert.deepEqual(JSON.parse(options.body), {
        clientId: "test",
        installationId: "installation-fixture",
      });
      return Response.json(
        envelope({ challengeId: "a", nonce: "b", expiresAt: now }),
        { status: 201 },
      );
    },
  });
  assert.equal(Object.keys(client).length, Object.keys(operations).length + 1);
  const result = await client.authCreateChallenge({
    body: { clientId: "test", installationId: "installation-fixture" },
  });
  assert.equal(result.body.data.challengeId, "a");
});

test("session reads encode repeated query values and surface authorized 304 responses", async () => {
  const client = createApiClient({
    baseUrl: "https://api.example.test",
    authenticate: (mode) => {
      assert.equal(mode, "session");
      return { accessToken: "test-token", session: "test-binding" };
    },
    fetch: async (url, options) => {
      assert.equal(url.pathname, "/v2/app/events/event%2Fid/matches");
      assert.deepEqual(url.searchParams.getAll("sourceWorkspaceIds"), [
        "w1",
        "w2",
      ]);
      assert.equal(url.searchParams.get("limit"), "25");
      assert.equal(options.headers.get("Authorization"), "Bearer test-token");
      assert.equal(options.headers.get("X-Lovat-Session"), "test-binding");
      assert.equal(options.headers.get("If-None-Match"), '"revision"');
      assert.equal(options.redirect, "error");
      return new Response(null, {
        status: 304,
        headers: { ETag: '"revision"', "X-Request-Id": "fixture" },
      });
    },
  });
  const result = await client.eventsMatches({
    params: { eventId: "event/id" },
    query: { sourceWorkspaceIds: ["w1", "w2"], limit: 25 },
    ifNoneMatch: '"revision"',
  });
  assert.deepEqual(result, {
    ok: false,
    status: 304,
    body: null,
    etag: '"revision"',
    requestId: "fixture",
    location: null,
    replayed: false,
  });
});

test("writes preserve validators and normalize problem responses", async () => {
  const client = createApiClient({
    baseUrl: "https://api.example.test",
    authenticate: () => ({ accessToken: "token", session: "binding" }),
    fetch: async (_, options) => {
      assert.equal(options.method, "PATCH");
      assert.equal(options.headers.get("If-Match"), '"revision"');
      assert.equal(
        options.headers.get("Idempotency-Key"),
        "idempotency-fixture",
      );
      return Response.json(
        {
          type: "about:blank",
          title: "Conflict",
          status: 412,
          code: "revision_conflict",
          detail: "Reload the report",
          requestId: "fixture",
          fieldErrors: [],
        },
        { status: 412 },
      );
    },
  });
  await assert.rejects(
    client.reportsNotesUpdate({
      params: { reportId: "report" },
      body: { text: "Revised note" },
      ifMatch: '"revision"',
      idempotencyKey: "idempotency-fixture",
    }),
    (error) =>
      error instanceof ApiClientError &&
      error.code === "revision_conflict" &&
      error.status === 412 &&
      error.requestId === "fixture",
  );
});

test("invalid success envelopes are rejected and canceled requests stay canceled", async () => {
  const client = createApiClient({
    baseUrl: "https://api.example.test",
    authenticate: () => ({ accessToken: "token", session: "binding" }),
    fetch: async () => Response.json({ data: {} }),
  });
  await assert.rejects(client.profileGet({}), {
    code: "invalid_api_response",
    status: 200,
  });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(client.profileGet({ signal: controller.signal }), {
    name: "AbortError",
  });
});
