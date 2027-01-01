import test from "node:test";
import assert from "node:assert/strict";
import {
  validAnswers,
  validateQuestion,
  validateShifts,
} from "../dist/index.js";
const q = (kind, more = {}) => ({
  id: "q",
  kind,
  title: "Question",
  hint: "",
  required: true,
  minimum: 0,
  maximum: 2,
  maxPhotos: 2,
  options: [
    { id: "a", label: "A", hint: "" },
    { id: "b", label: "B", hint: "" },
  ],
  ...more,
});
test("capture and submission agree on ordinary question answers", () => {
  for (const [kind, answer, expected] of [
    ["Rating", 1, true],
    ["Rating", 0, true],
    ["Rating", 1.5, false],
    ["Rating", 3, false],
    ["Short Answer Text", "  ", false],
    ["Short Answer Text", "a", true],
    ["Single select", "b", true],
    ["Single select", "x", false],
    ["Multiple Select", ["a", "b"], true],
    ["Multiple Select", ["a", "a"], false],
    ["Multiple Select", [], false],
  ]) {
    for (const mode of ["capture", "submission", "post-match"])
      assert.equal(validAnswers([q(kind)], { q: answer }, mode), expected);
  }
});
test("photos preserve local and server validation boundaries", () => {
  const local = "data:image/jpeg;base64,YQ==";
  const ref =
    "lovat-photo:forms/8033/" +
    ("a".repeat(64) + "/").repeat(4) +
    "0/" +
    "b".repeat(64);
  assert.equal(validAnswers([q("Photo")], { q: [local] }, "capture"), true);
  assert.equal(validAnswers([q("Photo")], { q: [ref] }, "capture"), false);
  assert.equal(validAnswers([q("Photo")], { q: [ref] }, "submission"), true);
  assert.equal(validAnswers([q("Photo")], { q: [local] }, "post-match"), false);
  assert.equal(
    validAnswers([q("Photo")], { q: ["file:///private"] }, "submission"),
    false,
  );
});
test("unknown IDs and missing private answers fail safely", () => {
  const question = q("Rating", { required: false });
  assert.equal(validAnswers([question], { other: 1 }, "capture"), false);
  assert.equal(validAnswers([question], { q: null }, "capture"), true);
  assert.equal(validAnswers([question], { q: null }, "post-match"), false);
  assert.equal(validAnswers([question], {}, "post-match"), true);
});
test("builder rejects invalid bounds and repeat choices", () => {
  assert.deepEqual(
    validateQuestion(q("Rating", { minimum: -5, maximum: 3 })),
    {},
  );
  assert.ok(validateQuestion(q("Rating", { maximum: 101 })).range);
  assert.ok(validateQuestion(q("Photo", { maxPhotos: 11 })).maxPhotos);
  assert.ok(
    validateQuestion(
      q("Single select", {
        options: [
          { id: "a", label: "A", hint: "" },
          { id: "a", label: "B", hint: "" },
        ],
      }),
    ).options,
  );
});
test("shift rules preserve inclusive conflicts and distinct stations", () => {
  const shift = {
    start: 1,
    end: 4,
    level: "qualification",
    slots: { R1: ["a"], B1: ["b"] },
  };
  assert.equal(validateShifts([shift], "match"), null);
  assert.ok(validateShifts([shift, { ...shift, start: 4, end: 5 }], "match"));
  assert.ok(
    validateShifts([{ ...shift, slots: { R1: ["a"], B1: ["a"] } }], "match"),
  );
});

test("form response scope never attributes historical pit or short-label matches to an event", async () => {
  const { formResponseInEvent } = await import("../dist/index.js");
  assert.equal(formResponseInEvent({ match: null }, "2026test"), false);
  assert.equal(
    formResponseInEvent({ match: null, tournamentKey: "2026test" }, "2026test"),
    true,
  );
  assert.equal(
    formResponseInEvent({ match: "2026test_qm12" }, "2026test"),
    true,
  );
  assert.equal(formResponseInEvent({ match: "Q12" }, "2026test"), false);
  assert.equal(
    formResponseInEvent(
      { match: "2026test_qm12", tournamentKey: "2026other" },
      "2026test",
    ),
    false,
  );
  assert.equal(
    formResponseInEvent({ match: "2026testx_qm12" }, "2026test"),
    false,
  );
  assert.equal(
    formResponseInEvent(
      { match: null, tournamentKey: "2026other" },
      "2026test",
    ),
    false,
  );
});
