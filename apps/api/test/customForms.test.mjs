import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ServiceRouter } from "../dist/http/router.js";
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
function setup() {
  const actor = randomUUID();
  const revision = randomUUID();
  const form = {
    id: "test",
    name: "Pit scouting",
    target: "team",
    description: "",
    owner: "Lead",
    questions: [question],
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
  registerCustomForms(router);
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
        where.teamNumber === 8033 ? [current] : [],
      findUnique: async ({ where }) =>
        where.teamNumber_kind_id.teamNumber === 8033 &&
        where.teamNumber_kind_id.id === form.id
          ? current
          : null,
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
      .find((e) => e.method === "GET")
      .handle({ ...context, ...overrides });
  const submit = (body, overrides = {}) =>
    router.endpoints
      .find((e) => e.method === "POST")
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
    submit,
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
  const responses = x.current().payload.responses;
  assert.equal(responses.length, 1);
  assert.equal(responses[0].version, 1);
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
  assert.equal(x.current().payload.responses.length, 0);
});
