import assert from "node:assert/strict";
import { test } from "node:test";
import {
  liveDraftSchema,
  partnerMergeProposalSchema,
  partnerMergeApprovalSchema,
} from "../dist/dashboard.js";

test("live draft accepts valid chronological captain and pick actions", () => {
  const base = {
    id: "2026casnf",
    eventId: "2026casnf",
    baseline: [11, 12, 13, 14],
  };
  const captain = { team: 11, slot: "captain", alliance: 1 };
  const first = { team: 12, slot: "first", alliance: 1 };
  const second = { team: 13, slot: "second", alliance: 1 };
  assert.ok(
    liveDraftSchema.safeParse({ ...base, actions: [captain, first, second] })
      .success,
  );
  for (const actions of [
    [first],
    [captain, second],
    [captain, { ...first, team: 11 }],
    [captain, first, { ...first, team: 14 }],
    [{ ...captain, alliance: 9 }],
    [{ team: 0, slot: "crossed" }],
  ])
    assert.equal(
      liveDraftSchema.safeParse({ ...base, actions }).success,
      false,
    );
  assert.equal(
    liveDraftSchema.safeParse({ ...base, baseline: [11, 11], actions: [] })
      .success,
    false,
  );
});
test("merge contracts reject duplicate teams and any strategy data beyond rank order", () => {
  const proposal = {
    id: "d5816631-9bd3-4ab0-9be1-db9171a36729",
    eventId: "2026casnf",
    recipientTeam: 11,
    name: "Synthetic",
    teams: [12, 13],
  };
  assert.ok(partnerMergeProposalSchema.safeParse(proposal).success);
  assert.equal(
    partnerMergeProposalSchema.safeParse({
      ...proposal,
      notes: { 12: "private" },
    }).success,
    false,
  );
  assert.equal(
    partnerMergeProposalSchema.safeParse({ ...proposal, teams: [12, 12] })
      .success,
    false,
  );
  assert.ok(
    partnerMergeApprovalSchema.safeParse({
      revision: "rev",
      teams: [12, 13],
      name: "Merged",
    }).success,
  );
  assert.equal(
    partnerMergeApprovalSchema.safeParse({
      revision: "rev",
      teams: [],
      name: "Merged",
    }).success,
    false,
  );
});

test("serpentine draft validates skips, roster backups, and event-specific captain eligibility", () => {
  const plan = {
    id: "2026casnf",
    eventId: "2026casnf",
    baseline: [11, 12, 13, 14],
    format: "serpentine",
    allianceCount: 2,
    allowDeclinedCaptains: true,
    backups: { first: [13], second: [14] },
    actions: [
      { slot: "declined", team: 11 },
      { slot: "captain", team: 11, alliance: 1 },
      { slot: "captain", team: 12, alliance: 2 },
      { slot: "skip-first", alliance: 1 },
      { slot: "first", team: 13, alliance: 2 },
      { slot: "skip-second", alliance: 2 },
      { slot: "second", team: 14, alliance: 1 },
    ],
  };
  assert.ok(liveDraftSchema.safeParse(plan).success);
  assert.equal(
    liveDraftSchema.safeParse({ ...plan, allowDeclinedCaptains: false })
      .success,
    false,
  );
  assert.equal(
    liveDraftSchema.safeParse({
      ...plan,
      actions: [...plan.actions.slice(0, 5), plan.actions[6]],
    }).success,
    false,
  );
  assert.equal(
    liveDraftSchema.safeParse({
      ...plan,
      backups: { first: [13, 13], second: [] },
    }).success,
    false,
  );
});
