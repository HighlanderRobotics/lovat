import { createHash } from "node:crypto";
import { z } from "zod";
import {
  picklistWorkspaceSchema,
  type PicklistWorkspaceDocument,
} from "@lovat/api/dashboard";
import type { Prisma } from "@lovat/db";
import { HttpError } from "../errors.js";
import {
  input,
  team,
  user,
  writable,
  notFound,
  type Context,
  type ServiceRouter,
} from "../http/router.js";

const actorKey = (id: string) => createHash("sha256").update(id).digest("hex");
const conflict = (message: string): never => {
  throw new HttpError(409, "PICKLIST_EDIT_CONFLICT", message);
};
const content = (v: PicklistWorkspaceDocument) => {
  const {
    leases: _leases,
    clientId: _clientId,
    change: _change,
    restoreRevision: _restoreRevision,
    ...rest
  } = v;
  return rest;
};
export async function assertPicklistEvent(ctx: Context, eventId: string) {
  writable(ctx);
  if (
    !eventId ||
    !(await ctx.db.teamTournament.findUnique({
      where: {
        teamNumber_tournamentKey: {
          teamNumber: team(ctx),
          tournamentKey: eventId,
        },
      },
    }))
  )
    throw new HttpError(
      403,
      "EVENT_REQUIRED",
      "Your team must attend this tournament",
    );
}
export async function validatePicklistWorkspace(
  tx: Prisma.TransactionClient,
  ctx: Context,
  value: PicklistWorkspaceDocument,
  previous: unknown,
  now = Date.now(),
): Promise<PicklistWorkspaceDocument> {
  const owner = team(ctx),
    who = user(ctx),
    actor = actorKey(who.id);
  const roster = await tx.teamTournament.findMany({
    where: { tournamentKey: value.eventId },
    select: { teamNumber: true },
  });
  const allowed = new Set(roster.map((row) => row.teamNumber));
  if (!allowed.has(owner) || value.teams.some((n) => !allowed.has(n)))
    throw new HttpError(
      403,
      "INVALID_TEAM",
      "Only current tournament roster teams are allowed",
    );
  const old = previous ? input(picklistWorkspaceSchema, previous) : null;
  if (!old) {
    if (value.change !== "edit" || Object.keys(value.leases).length)
      conflict("Create the picklist before editing a cell");
    return { ...value, leases: {}, change: "edit" };
  }
  if (old.eventId !== value.eventId || old.listId !== value.listId)
    conflict("Picklist identity cannot change");
  const active = Object.fromEntries(
    Object.entries(old.leases).filter(([, l]) => l.expiresAt > now),
  );
  const owns = (l: (typeof active)[string]) =>
    l.actor === actor && l.clientId === value.clientId;
  if (value.change === "restore") {
    if (Object.values(active).some((l) => !owns(l)))
      conflict("Another editor is editing a note");
    const past = await tx.dashboardResourceRevision.findFirst({
      where: {
        teamNumber: owner,
        kind: "picklist-workspaces",
        resourceId: value.id,
        revision: value.restoreRevision,
      },
    });
    if (!past || past.deleted) notFound("Picklist revision not found");
    const snapshot = input(picklistWorkspaceSchema, past.payload);
    if (snapshot.teams.some((n) => !allowed.has(n)))
      conflict("Historical roster changed; restore is unavailable");
    return {
      ...snapshot,
      clientId: value.clientId,
      change: "edit",
      leases: {},
    };
  }
  if (
    value.change === "lease" &&
    JSON.stringify(content(old)) !== JSON.stringify(content(value))
  )
    conflict("A lease request cannot change picklist contents");
  // Each note mutation requires the caller's valid lease. Deleting a column
  // requires no other active editor and deletes its notes as a single action.
  const noteColumns = new Set(value.noteColumns.map((c) => c.id));
  for (const key of new Set([
    ...Object.keys(old.notes),
    ...Object.keys(value.notes),
  ])) {
    if ((old.notes[key] ?? "") === (value.notes[key] ?? "")) continue;
    const lock = active[key];
    if (
      !noteColumns.has(key.split(":")[1]) ||
      !value.teams.includes(Number(key.split(":")[0]))
    ) {
      if (lock && !owns(lock))
        conflict("A note in that column is being edited");
    } else if (!lock || !owns(lock))
      conflict("Acquire the note cell before changing it");
  }
  const leases: PicklistWorkspaceDocument["leases"] = {};
  for (const [key, lock] of Object.entries(active)) {
    const next = value.leases[key];
    if (!next) {
      if (!owns(lock)) conflict("Another editor owns this note cell");
      continue;
    }
    if (next.clientId !== lock.clientId || next.actor !== lock.actor)
      conflict("Another editor owns this note cell");
    leases[key] =
      owns(lock) && next.expiresAt !== lock.expiresAt
        ? { ...lock, expiresAt: now + 120000 }
        : lock;
  }
  for (const [key, next] of Object.entries(value.leases)) {
    if (active[key]) continue;
    // Expired leases can only be acquired by the current requesting client.
    if (next.clientId !== value.clientId) continue;
    if (value.change !== "lease") continue;
    leases[key] = {
      clientId: value.clientId,
      actor,
      editor: (who.username || "Scouting lead").slice(0, 100),
      expiresAt: now + 120000,
    };
  }
  return { ...value, leases };
}
export function registerPicklistWorkspaceHistory(router: ServiceRouter) {
  const path = "/v1/manager/workspace/picklist-workspaces/:id/history";
  async function authorize(ctx: Context) {
    await assertPicklistEvent(ctx, ctx.params.id.split(":")[0]);
    const row = await ctx.db.dashboardResource.findUnique({
      where: {
        teamNumber_kind_id: {
          teamNumber: team(ctx),
          kind: "picklist-workspaces",
          id: ctx.params.id,
        },
      },
    });
    if (!row || row.deleted || row.private) notFound();
  }
  router.add("GET", path, "verified", async (ctx) => {
    await authorize(ctx);
    const rows = await ctx.db.dashboardResourceRevision.findMany({
      where: {
        teamNumber: team(ctx),
        kind: "picklist-workspaces",
        resourceId: ctx.params.id,
        deleted: false,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { revision: true, createdAt: true, payload: true },
    });
    return {
      items: rows
        .filter(
          (row) =>
            input(picklistWorkspaceSchema, row.payload).change !== "lease",
        )
        .slice(0, 20)
        .map((row) => ({
          revision: row.revision,
          createdAt: row.createdAt.toISOString(),
        })),
    };
  });
  router.add("GET", path + "/:revision", "verified", async (ctx) => {
    await authorize(ctx);
    const row = await ctx.db.dashboardResourceRevision.findFirst({
      where: {
        teamNumber: team(ctx),
        kind: "picklist-workspaces",
        resourceId: ctx.params.id,
        revision: input(z.string().uuid(), ctx.params.revision),
        deleted: false,
      },
    });
    if (!row) notFound();
    return { ...input(picklistWorkspaceSchema, row.payload), leases: {} };
  });
}
