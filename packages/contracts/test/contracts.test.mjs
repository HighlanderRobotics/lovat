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

test("generated OpenAPI preserves authentication, preconditions and repeated filters", async () => {
  const { readFile } = await import("node:fs/promises");
  const { paths } = JSON.parse(
    await readFile(new URL("../openapi.json", import.meta.url), "utf8"),
  );
  const challenge = paths["/v2/app/auth/challenges"].post;
  assert.equal(challenge.parameters.length, 0);
  const registration = paths["/v2/app/auth/sessions"].post;
  assert.deepEqual(
    registration.parameters.map(({ name }) => name),
    ["Authorization", "Idempotency-Key"],
  );
  const matches = paths["/v2/app/events/{eventId}/matches"].get;
  assert.ok(matches.responses[304]);
  assert.deepEqual(
    matches.parameters.find(({ name }) => name === "sourceWorkspaceIds").schema,
    {
      type: "array",
      minItems: 1,
      maxItems: 50,
      uniqueItems: true,
      items: { type: "string", minLength: 1, maxLength: 128 },
    },
  );
  const notes = paths["/v2/app/reports/{reportId}/notes"];
  assert.ok(
    notes.get.parameters.some(({ name }) => name === "X-Lovat-Min-Revision"),
  );
  assert.ok(
    notes.patch.parameters.some(
      ({ name, required }) => name === "If-Match" && required,
    ),
  );
  const { MatchSummary } = await import("@lovat/contracts/events");
  const root = await import("@lovat/contracts");
  assert.equal(MatchSummary, root.MatchSummary);
});
