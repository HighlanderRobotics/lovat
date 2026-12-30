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

import { syncForm } from "../lib/forms/sync.ts";
import { createJournalStorage } from "../lib/forms/journalStorage.ts";
const photos = [
  "data:image/jpeg;base64,/9j/AA==",
  "data:image/jpeg;base64,/9j/AQ==",
];
const photoItem = (id) => ({
  ...item(id),
  submission: { ...item(id).submission, answers: { photo: photos, q: 4 } },
});
const ref = (i) =>
  "lovat-photo:forms/8033/" +
  ["a", "b", "c", "d"].map((x) => x.repeat(64)).join("/") +
  "/" +
  i +
  "/" +
  "e".repeat(64);
const photoAck = (i) => Response.json({ ref: ref(i) });
test("multi-photo upload checkpoints progress across app restart and no inline photos reach final submit", async () => {
  const { queue, storage } = setup();
  const record = photoItem("two-photos");
  await queue.enqueue(key, record, valid);
  const uploaded = [];
  await queue.flush(key, valid, (p, checkpoint) =>
    syncForm(
      p,
      valid,
      async (b) => {
        uploaded.push(b.index);
        if (b.index === 1) throw Error("network lost");
        return photoAck(b.index);
      },
      async () => assert.fail("must not finalize partial upload"),
      checkpoint,
    ),
  );
  const restarted = createFormQueue(storage);
  assert.deepEqual(
    (await restarted.pending(key, valid))[0].submission,
    record.submission,
  );
  await restarted.flush(key, valid, (p, checkpoint) =>
    syncForm(
      p,
      valid,
      async (b) => {
        uploaded.push(b.index);
        return photoAck(b.index);
      },
      async (body) => {
        assert.deepEqual(body.answers.photo, [ref(0), ref(1)]);
        assert.equal(JSON.stringify(body).includes("data:image"), false);
        return Response.json({ id: body.id });
      },
      checkpoint,
    ),
  );
  assert.deepEqual(uploaded, [0, 1, 1]);
  assert.deepEqual(await restarted.pending(key, valid), []);
});
test("lost final acknowledgement reuses all persisted photo receipts", async () => {
  const { queue, storage } = setup();
  await queue.enqueue(key, photoItem("lost"), valid);
  let calls = 0;
  await queue.flush(key, valid, (p, c) =>
    syncForm(
      p,
      valid,
      async (b) => {
        calls++;
        return photoAck(b.index);
      },
      async () => {
        throw Error("lost final ack");
      },
      c,
    ),
  );
  const restarted = createFormQueue(storage);
  await restarted.flush(key, valid, (p, c) =>
    syncForm(
      p,
      valid,
      async () => assert.fail("already uploaded"),
      async (b) => Response.json({ id: b.id }),
      c,
    ),
  );
  assert.equal(calls, 2);
  assert.deepEqual(await restarted.pending(key, valid), []);
});
test("lost photo acknowledgement retries same slot, never finalizes incomplete media", async () => {
  const { queue } = setup();
  await queue.enqueue(key, photoItem("lost-photo"), valid);
  let first = true;
  const attempts = [];
  const send = (p, c) =>
    syncForm(
      p,
      valid,
      async (b) => {
        attempts.push(b.index);
        if (first) {
          first = false;
          throw Error("lost photo ack");
        }
        return photoAck(b.index);
      },
      async (b) => Response.json({ id: b.id }),
      c,
    );
  await queue.flush(key, valid, send);
  await queue.flush(key, valid, send);
  assert.deepEqual(attempts, [0, 0, 1]);
});
test("missing remote object resets receipt checkpoints and reuploads original photos", async () => {
  const { queue } = setup();
  await queue.enqueue(key, photoItem("missing"), valid);
  let n = 0;
  await queue.flush(key, valid, (p, c) =>
    syncForm(
      p,
      valid,
      async (b) => {
        n++;
        return photoAck(b.index);
      },
      async () => Response.json({ code: "PHOTO_MISSING" }, { status: 409 }),
      c,
    ),
  );
  assert.deepEqual((await queue.pending(key, valid))[0].uploaded, {});
  await queue.flush(key, valid, (p, c) =>
    syncForm(
      p,
      valid,
      async (b) => {
        n++;
        return photoAck(b.index);
      },
      async (b) => Response.json({ id: b.id }),
      c,
    ),
  );
  assert.equal(n, 4);
});
test("a scope switch during upload or final sync stops processing without discarding local media", async () => {
  const { queue } = setup();
  await queue.enqueue(key, photoItem("scope"), valid);
  let active = true;
  const check = () => {
    if (!active) throw Error("changed");
  };
  await assert.rejects(
    queue.flush(key, check, (p, c) =>
      syncForm(
        p,
        check,
        async () => {
          active = false;
          return photoAck(0);
        },
        async () => assert.fail("cross scope"),
        c,
      ),
    ),
    /changed/,
  );
  assert.deepEqual(
    (await queue.pending(key, valid))[0].submission,
    photoItem("scope").submission,
  );
});
test("malformed photo ack, storage checkpoint failure, and wrong final ack retain report", async () => {
  const { queue, storage } = setup();
  await queue.enqueue(key, photoItem("bad"), valid);
  await queue.flush(key, valid, (p, c) =>
    syncForm(
      p,
      valid,
      async () => Response.json({ ref: "not-real" }),
      async () => assert.fail("invalid ack"),
      c,
    ),
  );
  const original = storage.setItem;
  storage.setItem = async () => {
    throw Error("disk full");
  };
  await queue.flush(key, valid, (p, c) =>
    syncForm(
      p,
      valid,
      async (b) => photoAck(b.index),
      async () => assert.fail("failed checkpoint"),
      c,
    ),
  );
  storage.setItem = original;
  await queue.flush(key, valid, (p, c) =>
    syncForm(
      p,
      valid,
      async (b) => photoAck(b.index),
      async () => Response.json({ id: "wrong" }),
      c,
    ),
  );
  assert.equal((await queue.pending(key, valid)).length, 1);
});
test("new journal survives failed pointer commit and supports large records without storing photo data in KV", async () => {
  const { storage } = setup();
  const files = new Map();
  const fileIO = {
    read: async (k, g) => files.get(k + g),
    write: async (k, g, raw) => {
      files.set(k + g, raw);
    },
    remove: async (k, g) => files.delete(k + g),
  };
  const journal = createJournalStorage(storage, fileIO);
  const huge = "x".repeat(3 * 1024 * 1024);
  await journal.setItem(key, huge);
  assert.equal(await journal.getItem(key), huge);
  assert.equal(await storage.getItem(key + ":file-pointer"), "a");
  const write = storage.setItem;
  storage.setItem = async () => {
    throw Error("pointer failed");
  };
  await assert.rejects(journal.setItem(key, "replacement"), /pointer failed/);
  storage.setItem = write;
  assert.equal(await createJournalStorage(storage, fileIO).getItem(key), huge);
  await journal.setItem(key, "replacement");
  assert.equal(await journal.getItem(key), "replacement");
  await journal.removeItem(key);
  assert.equal(await journal.getItem(key), null);
  assert.equal(files.size, 0);
});
test("old pending inline records retain pre-upgrade payload and never split acknowledgements", async () => {
  const { storage } = setup();
  const legacy = photoItem("old"),
    path = key + ":pending:old";
  await storage.setItem(path, JSON.stringify(legacy));
  const fileIO = {
    read: async () => assert.fail(),
    write: async () => assert.fail(),
    remove: async () => {},
  };
  const queue = createFormQueue(createJournalStorage(storage, fileIO));
  await queue.flush(key, valid, (p, c) =>
    syncForm(
      p,
      valid,
      async () => assert.fail("legacy should replay original body"),
      async (b) => {
        assert.deepEqual(b, legacy.submission);
        return Response.json({ id: b.id });
      },
      c,
    ),
  );
  assert.equal(await storage.getItem(path), null);
});
test("50 queued multi-photo responses reconnect and drain without duplicate final writes", async () => {
  const { queue } = setup();
  await Promise.all(
    Array.from({ length: 50 }, (_, i) =>
      queue.enqueue(key, photoItem("batch" + i), valid),
    ),
  );
  const seen = new Set();
  const remain = await queue.flush(key, valid, (p, c) =>
    syncForm(
      p,
      valid,
      async (b) => photoAck(b.index),
      async (b) => {
        assert.ok(!seen.has(b.id));
        seen.add(b.id);
        return Response.json({ id: b.id });
      },
      c,
    ),
  );
  assert.equal(seen.size, 50);
  assert.deepEqual(remain, []);
});
