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

test("per-metric Redis entries reuse overlaps and reject a Worker revision during a fill", async (t) => {
  const { createMetricCache } = await import("../dist/metric-cache.js");
  const { games } = await import("@lovat/analysis");
  const prefix = "lovat:metric-spec:" + randomUUID() + ":";
  const state = createState(url.href, prefix);
  await state.connect();
  t.after(async () => {
    for await (const keys of state.client.scanIterator({
      MATCH: prefix + "*",
    })) {
      if (keys.length) await state.client.del(keys);
    }
    await state.close();
  });
  await state.client.mSet({
    [prefix + "revision:0"]: "1",
    [prefix + "revision:42"]: "8",
    [prefix + "revision:43"]: "2",
  });
  const game = games.get(2026);
  const cache = createMetricCache(state.metrics, game);
  const scope = {
    userId: "fixture",
    teamNumber: 42,
    role: "ANALYST",
    sources: {
      teams: { mode: "INCLUDE", items: [42] },
      tournaments: { mode: "EXCLUDE", items: [] },
    },
  };
  const first = {
    season: 2026,
    teams: [42],
    metrics: ["totalPoints", "autoPoints"],
    timeline: true,
  };
  const calls = [];
  let value = 1;
  let race = false;
  const compute = async (request) => {
    calls.push([request.teams, request.metrics]);
    const fresh = Object.fromEntries(
      request.teams.map((team) => {
        const metrics = Object.fromEntries(
          request.metrics.map((id) => [
            id,
            {
              value,
              samples: 1,
              version: game.metrics.get(id).metadata.version,
            },
          ]),
        );
        return [
          team,
          {
            metrics,
            timeline: [{ matchKey: "q1", tournamentKey: "event", metrics }],
          },
        ];
      }),
    );
    if (race) {
      race = false;
      value++;
      await state.client.set(prefix + "revision:42", "9");
    }
    return { season: 2026, teams: fresh };
  };
  await cache(scope, first, compute);
  const overlap = {
    ...first,
    teams: [42, 43],
    metrics: ["totalPoints", "teleopPoints"],
  };
  const mixed = await cache(scope, overlap, compute);
  assert.deepEqual(calls, [
    [[42], ["totalPoints", "autoPoints"]],
    [[42], ["teleopPoints"]],
    [[43], ["totalPoints", "teleopPoints"]],
  ]);
  assert.equal(mixed.teams["42"].timeline[0].metrics.totalPoints.value, 1);
  assert.deepEqual(await cache(scope, overlap, compute), mixed);
  assert.equal(calls.length, 3);
  race = true;
  const invalidated = await cache(
    scope,
    { ...first, metrics: ["autoPoints", "teleopPoints", "driverAbility"] },
    compute,
  );
  assert.equal(invalidated.teams["42"].metrics.autoPoints.value, 2);
  assert.equal(invalidated.teams["42"].metrics.teleopPoints.value, 2);
  const updated = await cache(scope, overlap, compute);
  assert.equal(updated.teams["42"].metrics.totalPoints.value, 2);
  assert.equal(updated.teams["43"].metrics.totalPoints.value, 1);
  await state.client.del(prefix + "revision:42");
  value = 3;
  const missed = await cache(scope, first, compute);
  assert.equal(missed.teams["42"].metrics.totalPoints.value, 3);
});

test("durable revisions reject cached results before worker publication", async () => {
  const { guardMetricStore } = await import("../dist/metric-cache-redis.js");
  let revision = "1";
  let publications = 0;
  const snapshot = { epoch: "test", revisions: ["1"] };
  const store = guardMetricStore(
    {
      snapshot: async () => snapshot,
      read: async () => ["old-result"],
      publish: async () => {
        publications++;
        revision = "3";
        return true;
      },
    },
    async () => [revision],
  );
  assert.deepEqual(await store.read([42], snapshot, ["metric"]), [
    "old-result",
  ]);
  revision = "2";
  assert.equal(await store.read([42], snapshot, ["metric"]), null);
  assert.equal(await store.publish([42], snapshot, []), false);
  assert.equal(publications, 0);
  revision = "1";
  assert.equal(await store.publish([42], snapshot, []), false);
  assert.equal(publications, 1);
});

test("a missing Redis revision is zero only when the durable revision agrees", async (t) => {
  const { guardMetricStore } = await import("../dist/metric-cache-redis.js");
  const prefix = "lovat:metric-zero:" + randomUUID() + ":";
  const state = createState(url.href, prefix, {
    guardMetricRevisionsInPostgres: true,
  });
  await state.connect();
  t.after(async () => {
    await state.client.del([
      prefix + "metric:v1:example",
      prefix + "revision:42",
    ]);
    await state.close();
  });
  let committed = "0";
  const store = guardMetricStore(state.metrics, async () => [committed]);
  const snapshot = await store.snapshot([42]);
  assert.deepEqual(snapshot.revisions, ["0"]);
  assert.deepEqual(await store.read([42], snapshot, ["example"]), [null]);
  assert.equal(
    await store.publish([42], snapshot, [{ key: "example", value: "value" }]),
    true,
  );
  assert.deepEqual(await store.read([42], snapshot, ["example"]), ["value"]);
  committed = "1";
  assert.equal(await store.read([42], snapshot, ["example"]), null);
  assert.equal(
    await store.publish([42], snapshot, [{ key: "example", value: "stale" }]),
    false,
  );
  await state.client.set(prefix + "revision:42", "1");
  assert.equal(await store.read([42], snapshot, ["example"]), null);
  const updated = await store.snapshot([42]);
  assert.deepEqual(updated.revisions, ["1"]);
  assert.deepEqual(await store.read([42], updated, ["new-revision-key"]), [
    null,
  ]);
});
