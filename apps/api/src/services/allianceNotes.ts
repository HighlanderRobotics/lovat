import { createHash, randomUUID } from "node:crypto";
import { allianceNotesSchema } from "@lovat/api/dashboard";
import { z } from "zod";
import {
  ServiceRouter,
  Reply,
  input,
  team,
  user,
  notFound,
  type Context,
} from "../http/router.js";
import { HttpError } from "../errors.js";
import type { Prisma } from "@lovat/db";
const note = z.object({ body: z.string().max(10000), updatedAt: z.string() });
const payload = z.object({ notes: z.record(z.string(), note) });
type Tx = Prisma.TransactionClient;
async function membership(ctx: Context, db: Tx | Context["db"]) {
  const key = input(z.string().min(1).max(150), ctx.params.match);
  const slot = await db.teamMatchData.findFirst({
    where: {
      OR: [{ matchKey: key }, { key: { startsWith: key + "_" } }],
      teamNumber: team(ctx),
      matchType: { not: "PRACTICE" },
    },
    select: { matchKey: true, alliance: true },
  });
  if (!slot?.matchKey || !slot.alliance)
    throw new HttpError(
      403,
      "ALLIANCE_REQUIRED",
      "Only teams on this match alliance can access its strategy notes",
    );
  const partners = await db.teamMatchData.findMany({
    where: { matchKey: slot.matchKey, alliance: slot.alliance },
    select: { teamNumber: true },
    orderBy: { station: "asc" },
  });
  if (partners.length !== 3)
    throw new HttpError(
      409,
      "INCOMPLETE_ALLIANCE",
      "The official alliance is incomplete",
    );
  return {
    matchKey: slot.matchKey,
    alliance: slot.alliance,
    teams: partners.map((p) => p.teamNumber),
    id: slot.matchKey + ":" + slot.alliance,
  };
}
async function snapshot(
  db: Tx | Context["db"],
  group: Awaited<ReturnType<typeof membership>>,
) {
  const rows = await db.dashboardResource.findMany({
    where: {
      kind: "alliance-notes",
      id: group.id,
      teamNumber: { in: group.teams },
      deleted: false,
    },
    orderBy: { teamNumber: "asc" },
  });
  const merged: Record<string, z.infer<typeof note>> = {};
  for (const row of rows) {
    const data = payload.parse(row.payload);
    for (const [target, value] of Object.entries(data.notes))
      if (
        group.teams.includes(Number(target)) &&
        (!merged[target] || value.updatedAt > merged[target].updatedAt)
      )
        merged[target] = value;
  }
  const revision = createHash("sha256")
    .update(JSON.stringify(rows.map((r) => [r.teamNumber, r.revision])))
    .digest("hex");
  return allianceNotesSchema.parse({
    ...group,
    revision,
    notes: Object.fromEntries(
      Object.entries(merged).map(([target, value]) => [target, value.body]),
    ),
  });
}
export function registerAllianceNotes(router: ServiceRouter) {
  const path = "/v1/manager/alliance-notes/:match";
  router.add("GET", path, "verified", async (ctx) => {
    const group = await membership(ctx, ctx.db),
      value = await snapshot(ctx.db, group);
    return new Reply(value, 200, { ETag: '"' + value.revision + '"' });
  });
  router.add("PUT", path, "lead", async (ctx) => {
    const change = input(
      z
        .object({
          team: z.number().int().positive(),
          body: z.string().max(10000),
        })
        .strict(),
      ctx.body,
    );
    if (typeof ctx.headers["if-match"] !== "string")
      throw new HttpError(
        428,
        "PRECONDITION_REQUIRED",
        "Reload alliance notes before saving",
      );
    return ctx.db.$transaction(async (tx) => {
      const group = await membership(ctx, tx);
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${group.id}))::text`;
      if (!group.teams.includes(change.team))
        throw new HttpError(
          400,
          "ALLIANCE_TARGET_REQUIRED",
          "Notes can only describe teams on your alliance",
        );
      const current = await snapshot(tx, group);
      if (current.notes[String(change.team)] === change.body) return current;
      if (ctx.headers["if-match"] !== '"' + current.revision + '"')
        throw new HttpError(
          412,
          "REVISION_CONFLICT",
          "Alliance notes changed. Reload before saving your draft.",
        );
      const key = {
        teamNumber: team(ctx),
        kind: "alliance-notes",
        id: group.id,
      };
      const row = await tx.dashboardResource.findUnique({
        where: { teamNumber_kind_id: key },
      });
      if (row?.deleted) notFound();
      const old = row ? payload.parse(row.payload) : { notes: {} };
      const notes = {
        ...old.notes,
        [change.team]: {
          body: change.body,
          updatedAt: new Date().toISOString(),
        },
      };
      const data = {
        payload: { notes },
        revision: randomUUID(),
        private: false,
      };
      await tx.dashboardResource.upsert({
        where: { teamNumber_kind_id: key },
        create: { ...key, ownerId: user(ctx).id, ...data },
        update: data,
      });
      return snapshot(tx, group);
    });
  });
}
