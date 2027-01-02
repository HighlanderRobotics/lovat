import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { picklistWorkspaceSchema } from "@lovat/api/dashboard";
import {
  validatePicklistWorkspace,
  picklistAccess,
  authorizeWorkspaceWrite,
} from "../dist/services/picklistWorkspace.js";
const eventId = "2026test",
  listId = randomUUID(),
  noteId = randomUUID(),
  clientId = randomUUID(),
  clientB = randomUUID(),
  cell = "1:" + noteId;
const doc = () => ({
  id: eventId + ":" + listId,
  eventId,
  listId,
  name: "First pick",
  mode: "manual",
  teams: [1, 2],
  columns: ["rank"],
  noteColumns: [{ id: noteId, name: "notes" }],
  notes: {},
  pinned: [],
  assessments: {},
  criteria: [],
  layouts: [],
  leases: {},
  clientId,
  change: "edit",
});
const ctx = (id) => ({
  session: { tokenType: "jwt", user: { id, username: id, teamNumber: 1 } },
});
const tx = {
  teamTournament: {
    findMany: async () => [{ teamNumber: 1 }, { teamNumber: 2 }],
  },
  dashboardResourceRevision: {
    findFirst: async () => ({ payload: doc(), deleted: false }),
  },
};
test("shared workspace validates event order, cells, leases and scope", async () => {
  assert.equal(picklistWorkspaceSchema.safeParse(doc()).success, true);
  assert.equal(
    picklistWorkspaceSchema.safeParse({ ...doc(), teams: [1, 1] }).success,
    false,
  );
  assert.equal(
    picklistWorkspaceSchema.safeParse({
      ...doc(),
      notes: { ["3:" + noteId]: "invalid" },
    }).success,
    false,
  );
  await assert.rejects(
    validatePicklistWorkspace(tx, ctx("a"), { ...doc(), teams: [1, 4] }, null),
    /roster/,
  );
  const initial = await validatePicklistWorkspace(
    tx,
    ctx("a"),
    doc(),
    null,
    1000,
  );
  const locked = await validatePicklistWorkspace(
    tx,
    ctx("a"),
    {
      ...initial,
      change: "lease",
      leases: {
        [cell]: { clientId, actor: "", editor: "spoofed", expiresAt: 9e12 },
      },
    },
    initial,
    1000,
  );
  assert.equal(locked.leases[cell].editor, "a");
  assert.equal(locked.leases[cell].expiresAt, 121000);
  const stale = {
    ...locked,
    clientId: clientB,
    notes: { [cell]: "bad" },
    change: "edit",
  };
  await assert.rejects(
    validatePicklistWorkspace(tx, ctx("b"), stale, locked, 1200),
    /Acquire/,
  );
  await assert.rejects(
    validatePicklistWorkspace(
      tx,
      ctx("b"),
      { ...locked, clientId: clientB, leases: {}, change: "lease" },
      locked,
      1200,
    ),
    /owns/,
  );
  const edited = await validatePicklistWorkspace(
    tx,
    ctx("a"),
    { ...locked, notes: { [cell]: "accurate" }, leases: {}, change: "edit" },
    locked,
    2000,
  );
  assert.equal(edited.notes[cell], "accurate");
  assert.deepEqual(edited.leases, {});
  const newer = await validatePicklistWorkspace(
    tx,
    ctx("b"),
    {
      ...locked,
      clientId: clientB,
      change: "lease",
      leases: {
        [cell]: { clientId: clientB, actor: "", editor: "", expiresAt: 99 },
      },
    },
    locked,
    121001,
  );
  assert.equal(newer.leases[cell].editor, "b");
  await assert.rejects(
    validatePicklistWorkspace(
      tx,
      ctx("a"),
      { ...newer, clientId, change: "restore", restoreRevision: randomUUID() },
      newer,
      121002,
    ),
    /Another editor/,
  );
  const restored = await validatePicklistWorkspace(
    tx,
    ctx("b"),
    {
      ...newer,
      clientId: clientB,
      change: "restore",
      restoreRevision: randomUUID(),
    },
    newer,
    121002,
  );
  assert.deepEqual(restored.notes, {});
});

test("removed teams are a reversible roster subset and keep their notes", async () => {
  const original = { ...doc(), notes: { [cell]: "Keep this note" } };
  assert.equal(
    picklistWorkspaceSchema.safeParse({ ...original, removedTeams: [1] })
      .success,
    true,
  );
  assert.equal(
    picklistWorkspaceSchema.safeParse({ ...original, removedTeams: [4] })
      .success,
    false,
  );
  const removed = await validatePicklistWorkspace(
    tx,
    ctx("a"),
    { ...original, removedTeams: [1] },
    original,
  );
  assert.deepEqual(removed.removedTeams, [1]);
  assert.equal(removed.notes[cell], "Keep this note");
  const restored = await validatePicklistWorkspace(
    tx,
    ctx("a"),
    { ...removed, removedTeams: [] },
    removed,
  );
  assert.deepEqual(restored.removedTeams, []);
  assert.equal(restored.notes[cell], "Keep this note");
});

test("column ordering accepts existing metric, note and summary columns only", () => {
  const original = doc();
  const order = [
    noteId,
    "record",
    ...original.columns.filter((id) => id !== "rank"),
  ];
  assert.equal(
    picklistWorkspaceSchema.safeParse({ ...original, columnOrder: order })
      .success,
    true,
  );
  assert.equal(
    picklistWorkspaceSchema.safeParse({
      ...original,
      columnOrder: [...order, "unknown"],
    }).success,
    false,
  );
  assert.equal(
    picklistWorkspaceSchema.safeParse({
      ...original,
      columnOrder: [noteId, noteId],
    }).success,
    false,
  );
});

test("permission precedence, owner control, member validation, and old client compatibility", async () => {
  const permissions = {
    leads: "view",
    members: "none",
    users: [
      { id: "member", access: "edit" },
      { id: "blocked", access: "none" },
    ],
  };
  const row = { ownerId: "owner", payload: { ...doc(), permissions } };
  const actor = (id, role = "ANALYST") => ({ id, role });
  assert.equal(picklistAccess(row, actor("owner")), "edit");
  assert.equal(picklistAccess(row, actor("lead", "SCOUTING_LEAD")), "view");
  assert.equal(picklistAccess(row, actor("blocked", "SCOUTING_LEAD")), "none");
  assert.equal(picklistAccess(row, actor("member")), "edit");
  assert.equal(picklistAccess(row, actor("stranger")), "none");
  assert.equal(
    picklistAccess(
      { ownerId: "owner", payload: doc() },
      actor("lead", "SCOUTING_LEAD"),
    ),
    "edit",
  );
  const context = (id, role = "ANALYST") => ({
    session: { tokenType: "jwt", user: { id, role, teamNumber: 1 } },
  });
  const database = { user: { count: async () => 0 } };
  assert.deepEqual(
    (await authorizeWorkspaceWrite(database, context("member"), row, doc()))
      .permissions,
    permissions,
  );
  await assert.rejects(
    authorizeWorkspaceWrite(database, context("member"), row, {
      ...doc(),
      permissions: { ...permissions, members: "edit" },
    }),
    /owner/i,
  );
  await assert.rejects(
    authorizeWorkspaceWrite(
      database,
      context("lead", "SCOUTING_LEAD"),
      row,
      doc(),
    ),
    /view only/i,
  );
  await assert.rejects(
    authorizeWorkspaceWrite(database, context("stranger"), row, doc()),
    /not found/i,
  );
  await assert.rejects(
    authorizeWorkspaceWrite(database, context("owner"), row, {
      ...doc(),
      permissions: {
        ...permissions,
        users: [...permissions.users, { id: "external", access: "view" }],
      },
    }),
    /own team/i,
  );
  assert.equal(
    picklistWorkspaceSchema.safeParse({
      ...doc(),
      permissions: {
        ...permissions,
        users: [...permissions.users, permissions.users[0]],
      },
    }).success,
    false,
  );
});
