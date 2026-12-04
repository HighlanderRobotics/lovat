import test from "node:test";
import assert from "node:assert/strict";
import { createClient, ApiProblem } from "../dist/index.js";

test("generated methods inject credentials, cancellation, validators and original retry key", async () => {
  let calls = 0;
  const controller = new AbortController();
  const client = createClient({
    baseUrl: "https://api.example.invalid",
    credentials: async () => ({
      accessToken: "access",
      sessionToken: "binding",
    }),
    fetch: async (url, init) => {
      calls++;
      assert.equal(url.pathname, "/v2/app/preferences");
      assert.equal(init.headers.get("authorization"), "Bearer access");
      assert.equal(init.headers.get("x-lovat-session"), "binding");
      assert.equal(init.headers.get("if-none-match"), '"old"');
      assert.equal(init.signal, controller.signal);
      assert.equal(init.redirect, "error");
      return new Response(null, { status: 304, headers: { etag: '"old"' } });
    },
  });
  assert.deepEqual(
    await client.preferencesGet({ etag: '"old"', signal: controller.signal }),
    { status: 304, etag: '"old"' },
  );
  assert.equal(calls, 1);
});

test("mutations require explicit idempotency and never retry silently", async () => {
  let calls = 0;
  const client = createClient({
    baseUrl: "https://api.example.invalid",
    credentials: async () => ({
      accessToken: "access",
      sessionToken: "binding",
    }),
    fetch: async (_, init) => {
      calls++;
      assert.equal(init.headers.get("idempotency-key"), "original-key");
      return Response.json(
        {
          type: "https://api.lovat.app/problems/revision-conflict",
          title: "Changed",
          status: 412,
          code: "revision_conflict",
          detail: "Reload",
          requestId: "request",
        },
        { status: 412 },
      );
    },
  });
  await assert.rejects(
    client.preferencesUpdate({ body: { season: 2027 } }),
    /Idempotency key/,
  );
  assert.equal(calls, 0);
  await assert.rejects(
    client.preferencesUpdate({
      body: { season: 2027 },
      idempotencyKey: "original-key",
      ifMatch: '"tag"',
    }),
    (error) =>
      error instanceof ApiProblem && error.problem.code === "revision_conflict",
  );
  assert.equal(calls, 1);
});

test("malformed success bodies and oversized responses fail before consumers use them", async () => {
  const make = (fetch) =>
    createClient({
      baseUrl: "https://api.example.invalid",
      credentials: async () => ({
        accessToken: "access",
        sessionToken: "binding",
      }),
      fetch,
    });
  await assert.rejects(
    make(async () =>
      Response.json({ data: { secret: "unexpected" }, meta: {} }),
    ).preferencesGet({}),
    /Invalid success contract/,
  );
  await assert.rejects(
    make(
      async () => new Response("x".repeat(2 * 1024 * 1024 + 1)),
    ).preferencesGet({}),
    /Response too large/,
  );
});
