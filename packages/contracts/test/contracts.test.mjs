import test from "node:test";
import assert from "node:assert/strict";
import { Value } from "@sinclair/typebox/value";
import {
  TeamSourceRule,
  TournamentSourceRule,
  PreferencePatch,
  operations,
} from "../dist/index.js";

test("source schemas preserve both empty modes and reject widening fallbacks", () => {
  for (const mode of ["INCLUDE", "EXCLUDE"]) {
    assert.equal(Value.Check(TeamSourceRule, { mode, items: [] }), true);
    assert.equal(Value.Check(TournamentSourceRule, { mode, items: [] }), true);
  }
  for (const rule of [
    null,
    [],
    { mode: "ALL", items: [] },
    { mode: "INCLUDE", items: ["8033"] },
    { mode: "EXCLUDE", items: [0] },
    { mode: "EXCLUDE", items: [], role: "admin" },
  ])
    assert.equal(Value.Check(TeamSourceRule, rule), false);
  assert.equal(
    Value.Check(TournamentSourceRule, { mode: "INCLUDE", items: [8033] }),
    false,
  );
  assert.equal(Value.Check(PreferencePatch, {}), false);
  assert.equal(Value.Check(PreferencePatch, { role: "admin" }), false);
  assert.equal(Value.Check(PreferencePatch, { teamSourceRule: null }), false);
});

test("operation IDs and method/path pairs are unique and scoped", () => {
  const pairs = new Set();
  for (const op of Object.values(operations)) {
    assert.ok(op.path.startsWith("/v2/app/"));
    assert.equal(pairs.has(`${op.method} ${op.path}`), false);
    pairs.add(`${op.method} ${op.path}`);
  }
});
