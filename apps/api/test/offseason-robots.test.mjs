import { test } from "node:test";
import assert from "node:assert/strict";
import { offseasonAnalysisFilter, participantResolver } from "@lovat/db";

test("offseason aliases use provider evidence and accept numeric or suffixed keys", () => {
  const first = participantResolver({
    frc9971: "frc8033B",
    frc9972: "frc8033C",
  });
  assert.deepEqual(first("frc9971"), first("frc8033B"));
  assert.equal(first("frc9971").alias.displayName, "8033B");
  assert.equal(first("frc9972").alias.variant, "C");
  assert.equal(first("frc9971").teamNumber, 9971);
  assert.deepEqual(first("frc9973"), { teamNumber: 9973, alias: null });
  assert.deepEqual(participantResolver()("frc9971"), {
    teamNumber: 9971,
    alias: null,
  });
  assert.throws(() => first("frc8033D"), /mapping/);
  assert.throws(
    () => participantResolver({ frc9971: "frc8033B", frc9972: "frc8033B" }),
    /Ambiguous/,
  );
  assert.deepEqual(offseasonAnalysisFilter(true).OR[0], {
    robotBuildId: { not: null },
  });
  assert.equal(offseasonAnalysisFilter(false).robotBuildId, null);
});
