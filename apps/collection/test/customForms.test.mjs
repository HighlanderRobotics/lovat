import assert from "node:assert/strict";
import { test } from "node:test";
import { createFormQueue } from "../lib/forms/queue.ts";
import { cacheKey, complete, catalogSchema } from "../lib/forms/model.ts";

const scope = { origin: "https://alpha.example", team: 8033, scout: "scouter" };
const key = cacheKey(scope);
const valid = () => {};
const item = (id) => ({
  formId: "form",
  name: "Pit",
  submission: {
    id,
    revision: "12345678-1234-4234-8234-123456789abc",
    tournamentKey: "2027test",
    team: 1,
    match: null,
    alliance: null,
    answers: { q: 4 },
  },
});
function setup() {
  const rows = new Map();
  const storage = {
    getAllKeys: async () => [...rows.keys()],
    getItem: async (k) => rows.get(k) ?? null,
    setItem: async (k, v) => rows.set(k, v),
    removeItem: async (k) => rows.delete(k),
  };
  return { storage, queue: createFormQueue(storage) };
}
test("offline submissions survive a restart and lost acknowledgement", async () => {
  const { storage, queue } = setup();
  await queue.enqueue(key, item("one"), valid);
  await queue.flush(key, valid, async () => {
    throw Error("offline");
  });
  const restarted = createFormQueue(storage);
  assert.deepEqual(await restarted.pending(key, valid), [item("one")]);
  await restarted.flush(key, valid, async () => Response.json({ id: "wrong" }));
  assert.equal((await restarted.pending(key, valid)).length, 1);
  assert.deepEqual(
    await restarted.flush(key, valid, async () => Response.json({ id: "one" })),
    [],
  );
});
test("scout, team, and server data never cross queue scopes", async () => {
  const { queue } = setup();
  await queue.enqueue(key, item("one"), valid);
  for (const changed of [
    { scout: "other" },
    { team: 8433 },
    { origin: "https://prod.example" },
  ]) {
    const other = cacheKey({ ...scope, ...changed });
    assert.deepEqual(await queue.pending(other, valid), []);
    await queue.flush(other, valid, async () =>
      assert.fail("cross-scope upload"),
    );
  }
});
test("server rejects and interrupted identities preserve the original report", async () => {
  const { queue } = setup();
  await queue.enqueue(key, item("one"), valid);
  await queue.enqueue(key, item("two"), valid);
  await queue.flush(key, valid, async (p) =>
    p.submission.id === "one"
      ? new Response(null, { status: 400 })
      : Response.json({ id: "two" }),
  );
  assert.deepEqual(
    (await queue.pending(key, valid)).map((p) => p.submission),
    [item("one").submission],
  );
  let current = true;
  await assert.rejects(
    queue.flush(
      key,
      () => {
        if (!current) throw Error("changed");
      },
      async () => {
        current = false;
        return Response.json({ id: "one" });
      },
    ),
    /changed/,
  );
  assert.deepEqual(
    (await queue.pending(key, valid)).map((p) => p.submission),
    [item("one").submission],
  );
});
test("concurrent enqueue operations do not overwrite responses", async () => {
  const { queue } = setup();
  await Promise.all([
    queue.enqueue(key, item("one"), valid),
    queue.enqueue(key, item("two"), valid),
    queue.enqueue(key, item("one"), valid),
  ]);
  assert.equal((await queue.pending(key, valid)).length, 2);
});
const question = {
  id: "q",
  kind: "Rating",
  title: "Rating",
  hint: "",
  required: true,
  minimum: 1,
  maximum: 5,
  maxPhotos: 1,
  options: [],
};
const form = catalogSchema.parse({
  teams: [1],
  forms: [
    {
      id: "form",
      name: "Pit",
      description: "",
      version: 1,
      revision: item("one").submission.revision,
      target: "team",
      questions: [question],
      assignments: {},
      shifts: [],
    },
  ],
}).forms[0];
test("required answers, ranges, and unknown questions are validated", () => {
  for (const invalid of [
    {},
    { q: 0 },
    { q: 6 },
    { q: 2.5 },
    { q: "4" },
    { q: 4, other: "unexpected" },
  ])
    assert.equal(complete(form, invalid), false);
  assert.equal(complete(form, { q: 4 }), true);
  const photo = { ...form, questions: [{ ...question, kind: "Photo" }] };
  assert.equal(complete(photo, { q: ["file:///local.jpg"] }), false);
  assert.equal(complete(photo, { q: ["data:image/jpeg;base64,YQ=="] }), true);
});
