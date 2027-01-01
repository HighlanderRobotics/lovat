import { test } from "node:test";
import assert from "node:assert/strict";
import { reportReviewCommand } from "@lovat/api";
import { capturedReviewValue } from "../dist/services/reports/review.js";

test("review commands require a reason and bind corrected values to typed fields", () => {
  assert.equal(
    reportReviewCommand.safeParse({ field: "notes", value: "x", reason: " " })
      .success,
    false,
  );
  assert.equal(
    reportReviewCommand.safeParse({
      field: "eventQuantity",
      eventId: "one",
      value: 1.5,
      reason: "review",
    }).success,
    false,
  );
  assert.equal(
    reportReviewCommand.safeParse({
      field: "eventTime",
      eventId: "one",
      value: -1,
      reason: "review",
    }).success,
    false,
  );
  assert.equal(
    reportReviewCommand.safeParse({
      field: "endgameClimb",
      value: "L9",
      reason: "review",
    }).success,
    false,
  );
  assert.equal(
    reportReviewCommand.safeParse({
      field: "notes",
      value: "x",
      reason: "review",
      originalValue: "tampered",
    }).success,
    false,
  );
  assert.deepEqual(
    reportReviewCommand.parse({
      field: "eventQuantity",
      eventId: "one",
      value: 0,
      reason: " reviewed ",
    }),
    { field: "eventQuantity", eventId: "one", value: 0, reason: "reviewed" },
  );
});
test("review evidence comes from the stored report and capture event, never the client", () => {
  const raw = {
    notes: "Original_note",
    robotBrokeDescription: null,
    autoClimb: "NOT_ATTEMPTED",
    endgameClimb: "FAILED",
  };
  assert.deepEqual(
    capturedReviewValue(raw, {
      field: "notes",
      value: "new",
      reason: "review",
    }),
    { originalValue: "Original_note" },
  );
  assert.deepEqual(
    capturedReviewValue(raw, {
      field: "disposition",
      value: "needs_rescout",
      reason: "review",
    }),
    { originalValue: null },
  );
  assert.deepEqual(
    capturedReviewValue(
      raw,
      { field: "eventQuantity", eventId: "one", value: 10, reason: "review" },
      { action: "STOP_SCORING", time: 4, quantity: 7 },
    ),
    { originalValue: 7, eventAction: "STOP_SCORING" },
  );
  assert.throws(
    () =>
      capturedReviewValue(raw, {
        field: "eventTime",
        eventId: "unknown",
        value: 3,
        reason: "review",
      }),
    /Capture event not found/,
  );
  assert.throws(
    () =>
      capturedReviewValue(
        raw,
        { field: "eventQuantity", eventId: "one", value: 3, reason: "review" },
        { action: "START_MATCH", time: 0, quantity: null },
      ),
    /does not support a quantity/,
  );
});
