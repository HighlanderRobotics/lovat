import assert from "node:assert/strict";
import { test } from "node:test";
import {
  complete,
  loadPrivateQuestionsFrom,
} from "../lib/collection/privateQuestionCache.ts";

const revision = "12345678-1234-4234-8234-123456789abc";
const definition = {
  revision,
  questions: [
    {
      id: "rating",
      kind: "Rating",
      title: "Private synthetic rating",
      hint: "",
      required: true,
      minimum: 1,
      maximum: 5,
      options: [],
    },
  ],
};
const oldDefinition = {
  ...definition,
  revision: "87654321-1234-4234-8234-123456789abc",
};
const offline = async () => {
  throw new Error("Network disconnected");
};
const key = "post-match-questions:https://alpha.example.invalid:8033";
const setup = () => {
  let active = { number: 8033, code: "synthetic-code" };
  let origin = "https://alpha.example.invalid";
  const data = new Map();
  const deps = {
    team: () => active,
    origin: () => origin,
    fetchQuestions: async () => Response.json(definition),
    storage: {
      getItem: async (key) => data.get(key) ?? null,
      setItem: async (key, value) => data.set(key, value),
      removeItem: async (key) => data.delete(key),
    },
    timeoutMs: 100,
  };
  return {
    deps,
    data,
    setTeam: (team) => (active = team),
    setOrigin: (value) => (origin = value),
    load: (owner = 8033, signal = new AbortController().signal) =>
      loadPrivateQuestionsFrom(deps, owner, signal),
  };
};

test("downloads a definition, then restores the exact revision after a cold offline start", async () => {
  const first = setup();
  assert.deepEqual(await first.load(), definition);
  const restarted = setup();
  for (const [k, v] of first.data) restarted.data.set(k, v);
  restarted.deps.fetchQuestions = offline;
  assert.deepEqual(await restarted.load(), definition);
});

test("a reconnect replaces the old definition; offline reports can keep the original revision", async () => {
  const s = setup();
  s.data.set(key, JSON.stringify(oldDefinition));
  s.deps.fetchQuestions = offline;
  const captured = await s.load();
  s.deps.fetchQuestions = async () => Response.json(definition);
  assert.deepEqual(await s.load(), definition);
  s.deps.fetchQuestions = offline;
  assert.deepEqual(await s.load(), definition);
  assert.equal(captured.revision, oldDefinition.revision);
});

test("an intentional empty definition replaces old questions and is usable offline", async () => {
  const s = setup();
  s.data.set(key, JSON.stringify(oldDefinition));
  s.deps.fetchQuestions = async () => Response.json(null);
  assert.equal(await s.load(), null);
  assert.equal(s.data.get(key), "null");
  s.deps.fetchQuestions = offline;
  assert.equal(await s.load(), null);
});

test("first-use offline and corrupt cached data fail instead of inventing questions", async () => {
  const s = setup();
  s.deps.fetchQuestions = offline;
  await assert.rejects(s.load(), /Network disconnected/);
  for (const bad of [
    "not-json",
    '{"questions":[]}',
    JSON.stringify({
      ...definition,
      questions: Array(6).fill(definition.questions[0]),
    }),
  ]) {
    s.data.set(key, bad);
    await assert.rejects(s.load(), /Network disconnected/);
  }
});

test("a server outage or malformed online definition falls back to the last validated cache", async () => {
  const s = setup();
  s.data.set(key, JSON.stringify(oldDefinition));
  s.deps.fetchQuestions = async () =>
    new Response("Unavailable", { status: 503 });
  assert.deepEqual(await s.load(), oldDefinition);
  s.deps.fetchQuestions = async () => Response.json({ revision: "bad" });
  assert.deepEqual(await s.load(), oldDefinition);
  assert.equal(s.data.get(key), JSON.stringify(oldDefinition));
});

for (const status of [401, 403]) {
  test(`HTTP ${status} invalidates cached questions and never returns them`, async () => {
    const s = setup();
    s.data.set(key, JSON.stringify(oldDefinition));
    s.deps.fetchQuestions = async () => new Response("", { status });
    await assert.rejects(s.load(), /authorization expired/);
    assert.equal(s.data.has(key), false);
    s.deps.fetchQuestions = offline;
    await assert.rejects(s.load(), /Network disconnected/);
  });
}

test("authorization rejection cannot fall back even if storage deletion fails", async () => {
  const s = setup();
  s.data.set(key, JSON.stringify(oldDefinition));
  s.deps.fetchQuestions = async () => new Response("", { status: 403 });
  s.deps.storage.removeItem = async () => {
    throw new Error("storage failure");
  };
  await assert.rejects(s.load(), /storage failure/);
});

test("other teams and other API environments cannot read a cached definition", async () => {
  const s = setup();
  await s.load();
  s.deps.fetchQuestions = offline;
  s.setTeam({ number: 254, code: "other-team" });
  await assert.rejects(s.load(), /original scouting team/);
  await assert.rejects(s.load(254), /Network disconnected/);
  s.setTeam({ number: 8033, code: "synthetic-code" });
  s.setOrigin("https://production.example.invalid");
  await assert.rejects(s.load(), /Network disconnected/);
  s.setOrigin("https://alpha.example.invalid");
  assert.deepEqual(await s.load(), definition);
});

for (const change of ["team", "credential", "origin", "cancel"]) {
  test(`an in-flight response is discarded after ${change} changes`, async () => {
    const s = setup();
    const response = Promise.withResolvers();
    s.deps.fetchQuestions = () => response.promise;
    const controller = new AbortController();
    const pending = s.load(8033, controller.signal);
    if (change === "team") s.setTeam({ number: 254, code: "other" });
    if (change === "credential") s.setTeam({ number: 8033, code: "rotated" });
    if (change === "origin") s.setOrigin("https://other.example.invalid");
    if (change === "cancel") controller.abort();
    response.resolve(Response.json(definition));
    await assert.rejects(pending, /Team changed/);
    assert.equal(s.data.size, 0);
  });
}

test("abort while reading from disk prevents returning another team's definition", async () => {
  const s = setup();
  const read = Promise.withResolvers();
  const started = Promise.withResolvers();
  s.deps.fetchQuestions = offline;
  s.deps.storage.getItem = () => {
    started.resolve();
    return read.promise;
  };
  const controller = new AbortController();
  const pending = s.load(8033, controller.signal);
  await started.promise;
  controller.abort();
  read.resolve(JSON.stringify(definition));
  await assert.rejects(pending, /Team changed/);
});

test("a slow network is aborted and a cached definition is returned", async () => {
  const s = setup();
  s.data.set(key, JSON.stringify(oldDefinition));
  s.deps.timeoutMs = 5;
  let aborted = false;
  s.deps.fetchQuestions = (signal) =>
    new Promise((_, reject) => {
      signal.addEventListener(
        "abort",
        () => {
          aborted = true;
          reject(new Error("Timeout"));
        },
        { once: true },
      );
    });
  assert.deepEqual(await s.load(), oldDefinition);
  assert.equal(aborted, true);
});

test("an already canceled screen does not initiate a network request", async () => {
  const s = setup();
  let requests = 0;
  s.deps.fetchQuestions = async () => {
    requests++;
    return Response.json(definition);
  };
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(s.load(8033, controller.signal), /Team changed/);
  assert.equal(requests, 0);
});

test("an inability to write to local storage does not discard a valid network response", async () => {
  const s = setup();
  s.data.set(key, JSON.stringify(oldDefinition));
  s.deps.storage.setItem = async () => {
    throw new Error("disk full");
  };
  assert.deepEqual(await s.load(), definition);
});

test("cached required questions still gate a submission until answered", () => {
  assert.equal(complete(definition, {}), false);
  assert.equal(complete(definition, { rating: 3 }), true);
  const multiple = {
    ...definition,
    questions: [
      {
        ...definition.questions[0],
        kind: "Multiple Select",
        minimum: 2,
        maximum: 3,
        options: ["a", "b", "c"].map((id) => ({ id, label: id, hint: "" })),
      },
    ],
  };
  assert.equal(complete(multiple, { rating: ["a"] }), false);
  assert.equal(complete(multiple, { rating: ["a", "b"] }), true);
});

test("offline validation rejects incompatible answers before an upload can be queued", () => {
  for (const rating of [0, 6, 1.5, "3"]) {
    assert.equal(complete(definition, { rating }), false);
  }
  assert.equal(complete(definition, { rating: 3, unknown: "answer" }), false);
  const choices = ["a", "b", "c"].map((id) => ({ id, label: id, hint: "" }));
  const multiple = {
    ...definition,
    questions: [
      {
        ...definition.questions[0],
        kind: "Multiple Select",
        minimum: 2,
        maximum: 3,
        options: choices,
      },
    ],
  };
  assert.equal(complete(multiple, { rating: ["a", "a"] }), false);
  assert.equal(complete(multiple, { rating: ["a", "unknown"] }), false);
  const single = {
    ...multiple,
    questions: [{ ...multiple.questions[0], kind: "Single select" }],
  };
  assert.equal(complete(single, { rating: "a" }), true);
  assert.equal(complete(single, { rating: "unknown" }), false);
  const text = {
    ...definition,
    questions: [{ ...definition.questions[0], kind: "Short Answer Text" }],
  };
  assert.equal(complete(text, { rating: "  " }), false);
  assert.equal(complete(text, { rating: "Synthetic answer" }), true);
});
