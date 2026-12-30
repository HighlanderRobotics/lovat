import test from "node:test";
import assert from "node:assert/strict";
import {
  moveTeam,
  moveTeamDraft,
  rankTeams,
  knownOfficialScore,
} from "../dist/index.js";
test("immutable ordering, missing values last and stable ties", () => {
  const baseline = [3, 1, 2];
  assert.deepEqual(moveTeam(baseline, 3, 2), [1, 2, 3]);
  assert.deepEqual(baseline, [3, 1, 2]);
  assert.equal(moveTeamDraft([1, 2, 3], baseline, 3, 0), undefined);
  assert.deepEqual(
    rankTeams(
      [4, 3, 2, 1],
      (n) => n,
      (n) => ({ 1: 0, 2: 5, 3: 5, 4: null })[n],
    ),
    [2, 3, 1, 4],
  );
  assert.equal(knownOfficialScore(0), 0);
  assert.equal(knownOfficialScore(NaN), null);
});
