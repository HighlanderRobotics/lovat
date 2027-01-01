import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ServiceRouter } from "../dist/http/router.js";
import {
  responses,
  migrateResponsePhotos,
  writeResponse,
  responseKind,
} from "../dist/services/formResponses.js";
import { registerDashboard } from "../dist/services/dashboard.js";
import { registerCustomForms } from "../dist/services/customForms.js";

const question = {
  id: "rating",
  kind: "Rating",
  title: "Rating",
  hint: "",
  required: true,
  minimum: 1,
  maximum: 5,
  maxPhotos: 1,
  options: [],
};
function setup({ photos = false, bucketEnabled = true } = {}) {
  const actor = randomUUID();
  const revision = randomUUID();
  const form = {
    id: "test",
    name: "Pit scouting",
    target: "team",
    description: "",
    owner: "Lead",
    questions: [
      question,
      ...(photos
        ? [
            {
              ...question,
              id: "photo",
              kind: "Photo",
              required: true,
              maxPhotos: 10,
            },
          ]
        : []),
    ],
    version: 1,
    committed: true,
    acceptResponses: true,
    responses: [],
    assignments: {},
    shifts: [],
    eligibleScouterIds: [actor],
  };
  let current = {
    id: form.id,
    revision,
    payload: form,
    deleted: false,
    private: false,
  };
  const receipts = new Map();
  const history = new Map([[revision, current]]);
  const router = new ServiceRouter();
  const rows = new Map(),
    objects = new Map();
  let failBucket = false;
  const bucket = {
    put: async (key, bytes, type) => {
      if (failBucket) throw Error("unavailable");
      objects.set(key, { bytes, type });
    },
    exists: async (key) => {
      if (failBucket) throw Error("unavailable");
      return objects.has(key);
    },
    read: async (key) => objects.get(key),
  };
  registerCustomForms(router, bucketEnabled ? bucket : undefined);
  registerDashboard(router);
  const rowKey = (k) => JSON.stringify([k.teamNumber, k.kind, k.id]);

  const db = {
    scouter: {
      findFirst: async ({ where }) =>
        where.uuid === actor &&
        where.sourceTeamNumber === 8033 &&
        where.archived === false
          ? { uuid: actor }
          : null,
    },
    teamTournament: {
      findMany: async () => [{ teamNumber: 111 }],
      findUnique: async ({ where }) =>
        where.teamNumber_tournamentKey.teamNumber === 111 ? {} : null,
    },
    teamMatchData: { findMany: async () => [] },
    dashboardResource: {
      findMany: async ({ where }) =>
        where.teamNumber !== 8033
          ? []
          : where.kind === "forms"
            ? [current]
            : [...rows.values()].filter(
                (r) =>
                  r.teamNumber === where.teamNumber && r.kind === where.kind,
              ),
      findFirst: async ({ where }) =>
        where.teamNumber === 8033 &&
        where.kind === "forms" &&
        where.id === form.id
          ? current
          : null,
      findUnique: async ({ where }) =>
        where.teamNumber_kind_id.teamNumber === 8033 &&
        where.teamNumber_kind_id.kind === "forms" &&
        where.teamNumber_kind_id.id === form.id
          ? current
          : (rows.get(rowKey(where.teamNumber_kind_id)) ?? null),
      upsert: async ({ where, create, update }) => {
        const key = rowKey(where.teamNumber_kind_id);
        if (where.teamNumber_kind_id.kind === "forms") {
          current = { ...current, ...update };
          history.set(current.revision, current);
          return current;
        }
        const row = rows.has(key) ? { ...rows.get(key), ...update } : create;
        rows.set(key, row);
        return row;
      },
      update: async ({ data }) => {
        current = { ...current, ...data };
        history.set(current.revision, current);
        return current;
      },
    },
    dashboardResourceRevision: {
      findUnique: async ({ where }) =>
        receipts.get(where.teamNumber_commandId.commandId) ?? null,
      findFirst: async ({ where }) => history.get(where.revision) ?? null,
      create: async ({ data }) => {
        receipts.set(data.commandId, data);
        return data;
      },
    },
    $queryRaw: async () => [],
    $transaction: async (fn) => fn(db),
  };
  const context = {
    db,
    collectionTeam: 8033,
    headers: { "x-scouter-uuid": actor },
    query: { tournament: "2027test" },
    params: { id: form.id },
  };
  const get = (overrides = {}) =>
    router.endpoints
      .find((e) => e.path === "/collection/forms")
      .handle({ ...context, ...overrides });
  const submit = (body, overrides = {}) =>
    router.endpoints
      .find((e) => e.path.endsWith("/responses"))
      .handle({ ...context, body, ...overrides });
  const body = {
    id: randomUUID(),
    revision,
    tournamentKey: "2027test",
    team: 111,
    match: null,
    alliance: null,
    answers: { rating: 4 },
  };
  return {
    get,
    managerGet: () =>
      router.endpoints
        .find((e) => e.method === "GET" && e.path.endsWith("/:kind/:id"))
        .handle({
          ...context,
          params: { kind: "forms", id: form.id },
          session: {
            user: { id: "lead", teamNumber: 8033, role: "SCOUTING_LEAD" },
            tokenType: "jwt",
          },
        }),
    managerSave: (value, commandId = randomUUID()) =>
      router.endpoints
        .find((e) => e.method === "PUT" && e.path.endsWith("/:kind/:id"))
        .handle({
          ...context,
          params: { kind: "forms", id: form.id },
          session: {
            user: { id: "lead", teamNumber: 8033, role: "SCOUTING_LEAD" },
            tokenType: "jwt",
          },
          headers: {
            "if-match": JSON.stringify(current.revision),
            "idempotency-key": commandId,
          },
          body: value,
        }),
    bucket,
    db,
    submit,
    objects,
    rows,
    upload: (body, overrides = {}) =>
      router.endpoints
        .find((e) => e.path.endsWith("/photos"))
        .handle({ ...context, body, ...overrides }),
    download: (ref, owner = 8033) =>
      router.endpoints
        .find((e) => e.path === "/v1/manager/form-photos")
        .handle({
          ...context,
          session: { user: { teamNumber: owner } },
          query: { ref },
        }),
    responses: () => responses(db, 8033, current.payload),
    fail: () => {
      failBucket = true;
    },
    recover: () => {
      failBucket = false;
    },

    body,
    form,
    current: () => current,
    edit: (patch) => {
      current = {
        ...current,
        revision: randomUUID(),
        payload: { ...current.payload, ...patch },
      };
      history.set(current.revision, current);
    },
  };
}
test("collection gets only open eligible definitions, not responses", async () => {
  const x = setup();
  const { forms, teams } = await x.get();
  assert.deepEqual(teams, [111]);
  assert.equal(forms[0].id, x.form.id);
  assert.equal(forms[0].responses, undefined);
  x.edit({ acceptResponses: false });
  assert.deepEqual((await x.get()).forms, []);
  await assert.rejects(x.get({ collectionTeam: 8433 }), /Scout not found/);
});
test("offline capture uses historical questions and retries do not duplicate", async () => {
  const x = setup();
  x.edit({ questions: [{ ...question, maximum: 3 }], version: 2 });
  assert.deepEqual(await x.submit(x.body), { id: x.body.id });
  assert.deepEqual(await x.submit(x.body), { id: x.body.id });
  const responses = await x.responses();
  assert.equal(responses.length, 1);
  assert.equal(responses[0].version, 1);
  assert.equal(responses[0].tournamentKey, x.body.tournamentKey);
  assert.equal(responses[0].questions[0].maximum, 5);
  await assert.rejects(
    x.submit({ ...x.body, answers: { rating: 3 } }),
    /Response ID already used/,
  );
});
test("invalid targets, answers and cross-team actors cannot write", async () => {
  const x = setup();
  await assert.rejects(x.submit({ ...x.body, team: 222 }), /Target is not/);
  await assert.rejects(
    x.submit({ ...x.body, answers: { rating: 9 } }),
    /Answers do not match/,
  );
  await assert.rejects(
    x.submit(x.body, { collectionTeam: 8433 }),
    /Scout not found/,
  );
  x.edit({ acceptResponses: false });
  await assert.rejects(x.submit(x.body), /not available to this scouter/);
  x.edit({ acceptResponses: true, eligibleScouterIds: ["someone-else"] });
  await assert.rejects(x.submit(x.body), /not available to this scouter/);
  assert.equal((await x.responses()).length, 0);
});

const jpeg = (n = 20) =>
  "data:image/jpeg;base64," +
  Buffer.concat([
    Buffer.from([255, 216, 255]),
    Buffer.alloc(n, 7),
    Buffer.from([255, 217]),
  ]).toString("base64");
const photoBody = (x, index = 0, data = jpeg()) => ({
  responseId: x.body.id,
  revision: x.body.revision,
  questionId: "photo",
  index,
  data,
});
test("photo retries are content addressed and final response stores only references", async () => {
  const x = setup({ photos: true });
  const { ref } = await x.upload(photoBody(x));
  assert.equal((await x.upload(photoBody(x))).ref, ref);
  assert.equal(x.objects.size, 1);
  await assert.rejects(x.download(ref), /Photo unavailable/);
  const body = { ...x.body, answers: { rating: 4, photo: [ref] } };
  await x.submit(body);
  await x.submit(body);
  assert.equal((await x.responses()).length, 1);
  assert.deepEqual((await x.responses())[0].answers.photo, [ref]);
  assert.equal(x.current().payload.responses.length, 0);
  assert.equal(x.current().revision, x.body.revision);
  assert.equal((await x.download(ref)).body.data, jpeg());
  await assert.rejects(x.download(ref, 8433), /Photo unavailable/);
  assert.equal(
    [...x.rows.values()].some((row) => JSON.stringify(row).includes(jpeg())),
    false,
  );
});
test("upload validation rejects malformed data, wrong question, invalid index and wrong team", async () => {
  const x = setup({ photos: true });
  await assert.rejects(
    x.upload(photoBody(x, 0, "data:image/jpeg;base64,YQ==")),
    /Invalid image/,
  );
  await assert.rejects(
    x.upload({ ...photoBody(x), questionId: "rating" }),
    /does not match/,
  );
  await assert.rejects(x.upload(photoBody(x, 10)), /Invalid request/);
  await assert.rejects(
    x.upload(photoBody(x), { collectionTeam: 8433 }),
    /Scout not found/,
  );
  assert.equal(x.objects.size, 0);
});
test("swapped slots and cross-response references are rejected even if the object exists", async () => {
  const x = setup({ photos: true });
  const { ref } = await x.upload(photoBody(x, 1));
  await assert.rejects(
    x.submit({ ...x.body, answers: { rating: 4, photo: [ref] } }),
    /does not belong/,
  );
  const first = await x.upload(photoBody(x));
  await assert.rejects(
    x.submit({
      ...x.body,
      id: randomUUID(),
      answers: { rating: 4, photo: [first.ref] },
    }),
    /does not belong/,
  );
});
test("bucket outages and missing objects leave no response or receipt, recover on retry", async () => {
  const x = setup({ photos: true });
  x.fail();
  await assert.rejects(x.upload(photoBody(x)), /temporarily unavailable/);
  x.recover();
  const { ref } = await x.upload(photoBody(x));
  const body = { ...x.body, answers: { rating: 4, photo: [ref] } };
  x.fail();
  await assert.rejects(x.submit(body), /temporarily unavailable/);
  x.recover();
  x.objects.clear();
  await assert.rejects(x.submit(body), /uploaded again/);
  assert.equal((await x.responses()).length, 0);
  await x.upload(photoBody(x));
  await x.submit(body);
  x.fail(); // lost final ACK: no need for a healthy bucket to acknowledge a committed response
  assert.deepEqual(await x.submit(body), { id: body.id });
});
test("legacy inline pending requests upload once and preserve exact replay", async () => {
  const x = setup({ photos: true });
  const body = { ...x.body, answers: { rating: 4, photo: [jpeg()] } };
  await x.submit(body);
  await x.submit(body);
  assert.equal(x.objects.size, 1);
  assert.equal((await x.responses()).length, 1);
  assert.match((await x.responses())[0].answers.photo[0], /^lovat-photo:/);
});
test("responses can exceed 512 KiB and 1000 responses without rewriting a form", async () => {
  const x = setup();
  x.edit({ questions: [{ ...question, hint: "x".repeat(600) }], version: 2 });
  x.body.revision = x.current().revision;
  // 1100 captured question snapshots and independently stored responses.
  for (let i = 0; i < 1100; i++)
    await x.submit({ ...x.body, id: randomUUID() });
  const report = await x.responses();
  assert.equal(report.length, 1100);
  assert.ok(Buffer.byteLength(JSON.stringify(report)) > 512 * 1024);
  assert.equal(x.current().payload.responses.length, 0);
  assert.equal(x.current().revision, x.body.revision);
});
test("closed intake prevents final commit after upload; previously committed retry still succeeds", async () => {
  const x = setup({ photos: true });
  const { ref } = await x.upload(photoBody(x));
  x.edit({ acceptResponses: false });
  const body = { ...x.body, answers: { rating: 4, photo: [ref] } };
  await assert.rejects(x.submit(body), /not available/);
  x.edit({ acceptResponses: true });
  await x.submit(body);
  x.edit({ acceptResponses: false });
  assert.deepEqual(await x.submit(body), { id: x.body.id });
});
test("without configured bucket, non-photo scouting works but photo submission is retained as 503", async () => {
  const x = setup({ photos: true, bucketEnabled: false });
  await assert.rejects(x.upload(photoBody(x)), /temporarily unavailable/);
  assert.equal((await x.responses()).length, 0);
  const y = setup({ bucketEnabled: false });
  assert.deepEqual(await y.submit(y.body), { id: y.body.id });
});

test("Dashboard definition-only edits preserve submitted responses and can void a response", async () => {
  const x = setup({ photos: true });
  const { ref } = await x.upload(photoBody(x));
  await x.submit({ ...x.body, answers: { rating: 4, photo: [ref] } });
  const read = await x.managerGet();
  assert.equal(read.body.value.responses.length, 1);
  const definition = { ...read.body.value, responses: [], name: "Updated" };
  const saved = await x.managerSave(definition);
  assert.equal(saved.body.value.name, "Updated");
  assert.equal(saved.body.value.responses.length, 1);
  assert.equal(x.current().payload.responses.length, 0);
  const next = await x.managerSave({
    ...definition,
    voidedResponseIds: [x.body.id],
  });
  assert.equal(next.body.value.responses[0].voided, true);
  await assert.rejects(x.download(ref), /Photo unavailable/);
});
test("legacy bucket migration preserves response identity and is retry safe", async () => {
  const x = setup({ photos: true });
  const original = {
    id: x.body.id,
    formId: x.form.id,
    version: 1,
    team: 111,
    match: null,
    alliance: null,
    scouter: x.form.eligibleScouterIds[0],
    receivedAt: new Date().toISOString(),
    answers: { rating: 4, photo: [jpeg()] },
    questions: x.form.questions,
  };
  const migrated = await migrateResponsePhotos(x.bucket, 8033, original);
  const again = await migrateResponsePhotos(x.bucket, 8033, original);
  assert.deepEqual(migrated, again);
  assert.equal(x.objects.size, 1);
  await writeResponse(x.db, 8033, migrated);
  await writeResponse(x.db, 8033, again);
  assert.equal((await x.responses()).length, 1);
  assert.equal((await x.download(migrated.answers.photo[0])).body.data, jpeg());
});
