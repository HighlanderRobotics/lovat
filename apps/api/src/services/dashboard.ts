import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@lovat/db";
import { z } from "zod";
import { HttpError } from "../errors.js";
import {
  ServiceRouter,
  Reply,
  input,
  team,
  user,
  writable,
  notFound,
  type Context,
} from "../http/router.js";
import { kindSchema, resourceSchemas, formSchema } from "@lovat/api/dashboard";

const path = "/v1/manager/workspace/:kind";
function readable(ctx: Context) {
  const who = user(ctx);
  return {
    teamNumber: team(ctx),
    kind: input(kindSchema, ctx.params.kind),
    deleted: false,
    OR:
      who.role === "SCOUTING_LEAD"
        ? [{ private: false }, { ownerId: who.id }]
        : [{ private: false }],
  };
}
function record(row: {
  id: string;
  revision: string;
  payload: unknown;
  deleted: boolean;
}) {
  return {
    id: row.id,
    revision: row.revision,
    value: row.payload,
    deleted: row.deleted,
  };
}
export function registerDashboard(router: ServiceRouter) {
  router.add("GET", path, "verified", async (ctx) => {
    if (ctx.params.kind === "post-match") writable(ctx);
    const skip = input(
      z.coerce.number().int().min(0).max(100000).default(0),
      ctx.query.skip,
    );
    const rows = await ctx.db.dashboardResource.findMany({
      where: readable(ctx),
      orderBy: { id: "asc" },
      skip,
      take: 21,
    });
    return {
      items: rows.slice(0, 20).map(record),
      nextSkip: rows.length > 20 ? skip + 20 : null,
    };
  });
  router.add("GET", path + "/:id", "verified", async (ctx) => {
    if (ctx.params.kind === "post-match") writable(ctx);
    const row = await ctx.db.dashboardResource.findFirst({
      where: { ...readable(ctx), id: ctx.params.id },
    });
    if (!row) notFound();
    return new Reply(record(row), 200, { ETag: '"' + row.revision + '"' });
  });
  for (const method of ["PUT", "DELETE"]) {
    router.add(method, path + "/:id", "lead", async (ctx) => {
      const who = user(ctx);
      const owner = team(ctx);
      const kind = input(kindSchema, ctx.params.kind);
      const id = input(z.string().min(1).max(128), ctx.params.id);
      if (kind === "post-match" && (id !== "post-match" || method === "DELETE"))
        throw new HttpError(
          400,
          "INVALID_REQUEST",
          "Clear questions instead of deleting the definition",
        );
      const commandId = input(
        z.string().uuid(),
        ctx.headers["idempotency-key"],
      );
      const expected = ctx.headers["if-match"];
      if (typeof expected !== "string")
        throw new HttpError(
          428,
          "PRECONDITION_REQUIRED",
          "Reload before saving this item",
        );
      const deleting = method === "DELETE";
      const value = deleting ? null : input(resourceSchemas[kind], ctx.body);
      if (value && value.id !== id)
        throw new HttpError(
          400,
          "INVALID_REQUEST",
          "Resource identity does not match",
        );
      if (value && Buffer.byteLength(JSON.stringify(value)) > 512 * 1024)
        throw new HttpError(
          413,
          "RESOURCE_TOO_LARGE",
          "Keep this item below 512 KiB",
        );
      const hash = createHash("sha256")
        .update(JSON.stringify({ method, kind, id, expected, value }))
        .digest("hex");
      // A per-team transaction lock serializes identical retries, creation and CAS edits.
      const saved = await ctx.db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(${owner})::text`;
        const key = { teamNumber: owner, kind, id };
        const current = await tx.dashboardResource.findUnique({
          where: { teamNumber_kind_id: key },
        });
        if (current?.private && current.ownerId !== who.id) notFound();
        const receipt = await tx.dashboardResourceRevision.findUnique({
          where: { teamNumber_commandId: { teamNumber: owner, commandId } },
        });
        if (receipt) {
          if (receipt.actorId !== who.id || receipt.requestHash !== hash)
            throw new HttpError(
              409,
              "IDEMPOTENCY_MISMATCH",
              "This save key was already used for another change",
            );
          return {
            id: receipt.resourceId,
            revision: receipt.revision,
            payload: receipt.payload,
            deleted: receipt.deleted,
          };
        }
        if (current?.deleted) notFound();
        if (expected !== (current ? '"' + current.revision + '"' : '"new"'))
          throw new HttpError(
            412,
            "REVISION_CONFLICT",
            "This item changed on another device. Reload before saving.",
          );
        if (deleting && !current) notFound();
        if (kind === "forms" && current && value) {
          const old = input(formSchema, current.payload);
          const next = input(formSchema, value);
          if (old.target !== next.target)
            throw new HttpError(
              409,
              "IMMUTABLE_TARGET",
              "The form target cannot change",
            );
          const changed =
            JSON.stringify(old.questions) !== JSON.stringify(next.questions);
          if (
            changed
              ? next.version !== old.version + 1
              : next.version !== old.version && next.version !== old.version + 1
          )
            throw new HttpError(
              409,
              "INVALID_VERSION",
              "Definition changes require the next version",
            );
          // Response identity and its captured definition remain immutable after arrival.
          for (const prior of old.responses) {
            const r = next.responses.find((r) => r.id === prior.id);
            if (
              !r ||
              JSON.stringify({ ...r, voided: false }) !==
                JSON.stringify({ ...prior, voided: false })
            )
              throw new HttpError(
                409,
                "IMMUTABLE_RESPONSE",
                "Existing answers and captured questions cannot be overwritten",
              );
          }
        }
        if (kind === "forms" && value) {
          const next = input(formSchema, value);
          const old = current ? input(formSchema, current.payload) : null;
          const added = (next.eligibleScouterIds ?? []).filter(
            (id) => !(old?.eligibleScouterIds ?? []).includes(id),
          );
          if (
            new Set(next.eligibleScouterIds ?? []).size !==
            (next.eligibleScouterIds ?? []).length
          )
            throw new HttpError(
              400,
              "DUPLICATE_SCOUTER",
              "Select each scouter once",
            );
          if (
            added.length &&
            (await tx.scouter.count({
              where: {
                uuid: { in: added },
                sourceTeamNumber: owner,
                archived: false,
              },
            })) !== added.length
          )
            throw new HttpError(
              403,
              "INVALID_SCOUTER",
              "Choose active scouters from your team",
            );
        }
        const revision = randomUUID();
        const payload = (value ?? current!.payload) as Prisma.InputJsonValue;
        const privateItem =
          kind === "strategies" && value && "private" in value
            ? value.private
            : false;
        if (kind === "strategies" && value && "eventId" in value) {
          const event = await tx.tournament.findUnique({
            where: { key: value.eventId },
            select: { key: true },
          });
          if (!event) notFound("Tournament not found");
          if (value.matchKey) {
            const legacyPrefix = value.eventId + "_em";
            const suffix = value.matchKey.startsWith(legacyPrefix)
              ? value.matchKey.slice(legacyPrefix.length)
              : "";
            const legacyNumber = /^\d{1,4}$/.test(suffix)
              ? Number(suffix)
              : null;
            const match = await tx.match.findFirst({
              where: {
                tournamentKey: value.eventId,
                OR: [
                  { key: value.matchKey },
                  ...(legacyNumber === null
                    ? []
                    : [
                        {
                          teamSlots: {
                            some: {
                              matchType: "ELIMINATION" as const,
                              matchNumber: legacyNumber,
                            },
                          },
                        },
                      ]),
                ],
              },
              select: { key: true },
            });
            if (!match)
              throw new HttpError(
                400,
                "INVALID_MATCH",
                "Match does not belong to this tournament",
              );
          }
        }
        const row = await tx.dashboardResource.upsert({
          where: { teamNumber_kind_id: key },
          create: {
            ...key,
            ownerId: who.id,
            private: !!privateItem,
            revision,
            payload,
            deleted: deleting,
          },
          update: {
            revision,
            payload,
            private: !!privateItem,
            deleted: deleting,
          },
        });
        await tx.dashboardResourceRevision.create({
          data: {
            teamNumber: owner,
            commandId,
            kind,
            resourceId: id,
            actorId: who.id,
            requestHash: hash,
            revision,
            payload,
            deleted: deleting,
          },
        });
        return row;
      });
      return new Reply(record(saved), 200, {
        ETag: '"' + saved.revision + '"',
      });
    });
  }
}
