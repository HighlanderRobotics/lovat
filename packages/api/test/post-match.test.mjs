import { test } from "node:test";
import assert from "node:assert/strict";
import {
  postMatchDefinition,
  postMatchSubmission,
  validPostMatchAnswers,
} from "../dist/dashboard.js";

const base = {
  id: "rating",
  kind: "Rating",
  title: "Driver control",
  hint: "",
  required: true,
  minimum: 1,
  maximum: 5,
  maxPhotos: 1,
  options: [],
};
const definition = { id: "post-match", questions: [base] };
const revision = "d3bbeb30-fa3b-43c2-af10-20164d14365d";
test("team custom question definition enforces singleton, five questions and supported types", () => {
  assert.equal(postMatchDefinition.safeParse(definition).success, true);
  assert.equal(
    postMatchDefinition.safeParse({ ...definition, id: "other" }).success,
    false,
  );
  assert.equal(
    postMatchDefinition.safeParse({
      ...definition,
      questions: Array.from({ length: 6 }, (_, i) => ({
        ...base,
        id: String(i),
      })),
    }).success,
    false,
  );
  assert.equal(
    postMatchDefinition.safeParse({ ...definition, questions: [base, base] })
      .success,
    false,
  );
  assert.equal(
    postMatchDefinition.safeParse({
      ...definition,
      questions: [{ ...base, kind: "Photo" }],
    }).success,
    false,
  );
  assert.equal(
    postMatchDefinition.safeParse({ ...definition, questions: [] }).success,
    true,
  );
});
test("answers are checked against required fields, range and exact question identity", () => {
  assert.equal(
    validPostMatchAnswers(definition, { revision, answers: { rating: 3 } }),
    true,
  );
  assert.equal(
    validPostMatchAnswers(definition, { revision, answers: { rating: 6 } }),
    false,
  );
  assert.equal(
    validPostMatchAnswers(definition, { revision, answers: {} }),
    false,
  );
  assert.equal(
    validPostMatchAnswers(definition, {
      revision,
      answers: { rating: 3, other: "private" },
    }),
    false,
  );
  assert.equal(
    postMatchSubmission.safeParse({
      revision,
      answers: { rating: 3 },
      teamNumber: 1,
    }).success,
    false,
  );
});
test("multi-select validates option identities and cardinality", () => {
  const def = {
    ...definition,
    questions: [
      {
        ...base,
        kind: "Multiple Select",
        minimum: 1,
        maximum: 2,
        options: ["a", "b"].map((id) => ({ id, label: id, hint: "" })),
      },
    ],
  };
  assert.equal(
    validPostMatchAnswers(def, { revision, answers: { rating: ["a", "b"] } }),
    true,
  );
  assert.equal(
    validPostMatchAnswers(def, { revision, answers: { rating: ["a", "a"] } }),
    false,
  );
  assert.equal(
    validPostMatchAnswers(def, { revision, answers: { rating: ["c"] } }),
    false,
  );
});
