import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeRankOrders } from "../dist/services/picklistMerge.js";
test("merge uses normalized ranks, a last-place penalty for omitted teams, and deterministic ties", () => {
  assert.deepEqual(mergeRankOrders([1, 2, 3], [3, 2, 1]), [1, 2, 3]);
  assert.deepEqual(mergeRankOrders([2, 1], [2, 3]), [2, 1, 3]);
  assert.deepEqual(mergeRankOrders([1, 2, 3, 4], [3]), [3, 1, 2, 4]);
  assert.deepEqual(
    mergeRankOrders([1, 2, 3], [2, 3]),
    mergeRankOrders([2, 3], [1, 2, 3]),
  );
});
