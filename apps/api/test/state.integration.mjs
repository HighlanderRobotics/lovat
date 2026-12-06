import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  createScopedMutations,
  createScopedResults,
  RevisionUnavailable,
} from "@lovat/api/scopedCache";
import { createState } from "../dist/state.js";
const url = new URL(process.env.REDIS_URL ?? "redis://127.0.0.1:6379");
if (
  process.env.LOVAT_REDIS_TEST !== "1" ||
  !["localhost", "127.0.0.1"].includes(url.hostname)
)
  throw new Error("Enable LOVAT_REDIS_TEST with a loopback Redis service");
test("Redis enforces atomic budgets, consumes OAuth state once and expires cached values", async (t) => {
  const prefix = "lovat:rewrite-test:" + randomUUID() + ":",
    state = createState(url.href, prefix);
  const keys = [
    prefix + "rate:budget",
    prefix + "oauth:test",
    prefix + "analysis:test",
    prefix + "revision:8033",
  ];
  t.after(async () => {
    await state.client.del(keys);
    await state.close();
  });
  assert.equal(await state.ready(), true);
  const accepted = await Promise.all(
    Array.from({ length: 30 }, () => state.limiter.consume("budget", 3, 60)),
  );
  assert.equal(accepted.filter(Boolean).length, 3);
  assert.ok((await state.client.ttl(keys[0])) <= 60);
  await state.oauth.put("test", "8033", 600);
  const claims = await Promise.all([
    state.oauth.take("test"),
    state.oauth.take("test"),
  ]);
  assert.deepEqual(claims.sort(), ["8033", null].sort());
  await state.cache.set("test", "{}", 15);
  assert.equal(await state.cache.get("test"), "{}");
  assert.ok((await state.client.ttl(keys[2])) <= 15);
  await state.client.set(keys[3], "1234567890123456789");
  assert.deepEqual(await state.cache.generations([8033, 1]), [
    "1234567890123456789",
    "0",
  ]);
});

test("scoped results reject racing fills and preserve unrelated entries", async (t) => {
  const prefix = "lovat:rewrite-test:" + randomUUID() + ":";
  const state = createState(url.href, prefix);
  t.after(async () => {
    const keys = await state.client.keys(prefix + "*");
    if (keys.length) await state.client.del(keys);
    await state.close();
  });
  await state.connect();

  const store = state.revisions;
  const results = createScopedResults(store);
  const reports = ["reports:8033:2026casnf"];
  const unrelated = ["reports:1678:2026casnf"];
  const lockWrites = { withLocks: async (scopes, work) => work({ scopes }) };
  const mutations = createScopedMutations(store, lockWrites, randomUUID);
  const query = (scopes, compute) =>
    results({
      scopes,
      key: "metrics:totalPoints",
      ttl: 15,
      decode: (value) => (typeof value === "number" ? value : undefined),
      compute,
    });

  await assert.rejects(
    () => query(reports, () => assert.fail("missing metadata")),
    RevisionUnavailable,
  );
  await mutations.reconcile([...reports, ...unrelated], async () => ["0", "0"]);
  assert.deepEqual(await query(unrelated, async () => 42), {
    value: 42,
    hit: false,
  });

  const original = await store.snapshot(reports);
  const started = Promise.withResolvers();
  const resume = Promise.withResolvers();
  let computations = 0;
  const pending = query(reports, async () => {
    if (++computations > 1) return 70;
    started.resolve();
    await resume.promise;
    return 40;
  });
  await started.promise;
  await mutations.mutate(reports, async () => {
    assert.equal(await store.snapshot(reports), null);
    assert.equal(
      await store.publish(reports, original, "metrics:totalPoints", "40", 15),
      false,
    );
    await assert.rejects(
      () => query(reports, () => assert.fail("fenced scope")),
      RevisionUnavailable,
    );
    assert.deepEqual(
      await query(unrelated, () => assert.fail("unrelated hit")),
      { value: 42, hit: true },
    );
    return { result: null, revisions: ["1"] };
  });
  resume.resolve();
  assert.deepEqual(await pending, { value: 70, hit: false });
  assert.deepEqual(await query(reports, () => assert.fail("warm hit")), {
    value: 70,
    hit: true,
  });

  const beforeRollback = await store.snapshot(reports);
  await assert.rejects(
    mutations.mutate(reports, async () => {
      throw new Error("rollback");
    }),
    /rollback/,
  );
  assert.equal(await store.snapshot(reports), null);
  await mutations.reconcile(reports, async () => ["1"]);
  assert.equal(await store.current(reports, beforeRollback), false);
  assert.deepEqual(await query(reports, async () => 70), {
    value: 70,
    hit: false,
  });

  assert.equal(await store.fence(reports, "old-writer"), true);
  assert.equal(await store.fence(reports, "other-writer"), false);
  await mutations.reconcile(reports, async () => ["1"]);
  assert.equal(await store.fence(reports, "other-writer"), true);
  assert.equal(await store.finish(reports, "old-writer", ["0"]), false);
  assert.equal(await store.snapshot(reports), null);
  assert.equal(await store.finish(reports, "other-writer", ["2"]), true);

  const unavailable = async () => {
    throw new Error("Redis offline");
  };
  const offline = { ...store, fence: unavailable, snapshot: unavailable };
  await assert.rejects(
    createScopedMutations(offline, lockWrites, randomUUID).mutate(reports, () =>
      assert.fail("write without a fence"),
    ),
    (error) => error instanceof RevisionUnavailable && !error.committed,
  );
  await assert.rejects(
    createScopedResults(offline)({
      scopes: reports,
      key: "metrics",
      ttl: 15,
      decode: Number,
      compute: () => assert.fail("serve without a revision"),
    }),
    RevisionUnavailable,
  );
  const interrupted = { ...store, finish: unavailable };
  await assert.rejects(
    createScopedMutations(interrupted, lockWrites, randomUUID).mutate(
      reports,
      async () => ({
        result: null,
        revisions: ["3"],
      }),
    ),
    (error) => error instanceof RevisionUnavailable && error.committed,
  );
  assert.equal(await store.snapshot(reports), null);
  await mutations.reconcile(reports, async () => ["3"]);

  await state.client.del(prefix + "scoped:scope:" + reports[0]);
  await assert.rejects(
    () => query(reports, () => assert.fail("lost metadata")),
    RevisionUnavailable,
  );
});
