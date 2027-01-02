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
import {
  definition,
  fullForm,
  responses,
  writeResponse,
} from "./formResponses.js";
import {
  kindSchema,
  resourceSchemas,
  formSchema,
  liveDraftSchema,
  watchGroupsSchema,
  matchBriefSchema,
  picklistWorkspaceSchema,
} from "@lovat/api/dashboard";

import {
  assertPicklistEvent,
  authorizeWorkspaceWrite,
  picklistAccess,
  workspaceAccessRecord,
  registerPicklistWorkspaceHistory,
  validatePicklistWorkspace,
} from "./picklistWorkspace.js";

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
  registerPicklistWorkspaceHistory(router);
  router.add("GET", path, "verified", async (ctx) => {
    if (
      ["live-drafts", "watch-groups", "match-briefs"].includes(ctx.params.kind)
    )
      notFound("Read shared strategy items by event");
    if (ctx.params.kind === "post-match") writable(ctx);
    const event =
      ctx.params.kind === "picklist-workspaces"
        ? input(z.string().min(1).max(100), ctx.query.eventId)
        : undefined;
    if (event) await assertPicklistEvent(ctx, event);
    const skip = input(
      z.coerce.number().int().min(0).max(100000).default(0),
      ctx.query.skip,
    );
    const rows = await ctx.db.dashboardResource.findMany({
      where: {
        ...readable(ctx),
        ...(event ? { id: { startsWith: event + ":" } } : {}),
      },
      orderBy: { id: "asc" },
      skip,
      take: 21,
    });
    return {
      items: await Promise.all(
        rows
          .slice(0, 20)
          .filter((row) => !event || picklistAccess(row, user(ctx)) !== "none")
          .map(async (row) => ({
            ...record(
              ctx.params.kind === "forms"
                ? {
                    ...row,
                    payload: await fullForm(ctx.db, team(ctx), row.payload),
                  }
                : row,
            ),
            ...(event ? workspaceAccessRecord(row, ctx) : {}),
          })),
      ),
      nextSkip: rows.length > 20 ? skip + 20 : null,
    };
  });
  router.add("GET", path + "/:id", "verified", async (ctx) => {
    if (ctx.params.kind === "picklist-workspaces")
      await assertPicklistEvent(ctx, ctx.params.id.split(":")[0]);
    if (
      ["live-drafts", "watch-groups", "match-briefs"].includes(ctx.params.kind)
    ) {
      writable(ctx);
      const membership = await ctx.db.teamTournament.findUnique({
        where: {
          teamNumber_tournamentKey: {
            teamNumber: team(ctx),
            tournamentKey:
              ctx.params.kind === "match-briefs"
                ? ctx.params.id.split(":")[0]
                : ctx.params.id,
          },
        },
      });
      if (!membership)
        throw new HttpError(
          403,
          "EVENT_REQUIRED",
          "Your team must attend this tournament",
        );
    }
    if (ctx.params.kind === "post-match") writable(ctx);
    const row = await ctx.db.dashboardResource.findFirst({
      where: { ...readable(ctx), id: ctx.params.id },
    });
    if (
      !row ||
      (ctx.params.kind === "picklist-workspaces" &&
        picklistAccess(row, user(ctx)) === "none")
    )
      notFound();
    return new Reply(
      {
        ...record(
          ctx.params.kind === "forms"
            ? {
                ...row,
                payload: await fullForm(ctx.db, team(ctx), row.payload),
              }
            : row,
        ),
        ...(ctx.params.kind === "picklist-workspaces"
          ? workspaceAccessRecord(row, ctx)
          : {}),
      },
      200,
      { ETag: '"' + row.revision + '"' },
    );
  });
  for (const method of ["PUT", "DELETE"]) {
    router.add(method, path + "/:id", "verified", async (ctx) => {
      const who = user(ctx);
      const owner = team(ctx);
      const kind = input(kindSchema, ctx.params.kind);
      const id = input(z.string().min(1).max(128), ctx.params.id);
      writable(ctx);
      if (kind !== "picklist-workspaces" && who.role !== "SCOUTING_LEAD")
        throw new HttpError(
          403,
          "SCOUTING_LEAD_REQUIRED",
          "A scouting lead is required",
        );
      if (kind === "picklist-workspaces") {
        await assertPicklistEvent(ctx, id.split(":")[0]);
        if (method === "DELETE")
          throw new HttpError(
            400,
            "INVALID_REQUEST",
            "Shared picklists cannot be deleted",
          );
      }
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
      const raw = ctx.body as Record<string, unknown>;
      const voided =
        kind === "forms" && !deleting
          ? (input(
              z.array(z.string().min(1).max(128)).optional(),
              raw?.voidedResponseIds,
            ) ?? [])
          : [];
      const value = deleting
        ? null
        : input(
            resourceSchemas[kind],
            kind === "forms" && raw && typeof raw === "object"
              ? Object.fromEntries(
                  Object.entries(raw).filter(
                    ([k]) => k !== "voidedResponseIds",
                  ),
                )
              : ctx.body,
          );
      const storedValue =
        value && kind === "forms"
          ? definition(input(formSchema, value))
          : value;
      if (value && value.id !== id)
        throw new HttpError(
          400,
          "INVALID_REQUEST",
          "Resource identity does not match",
        );
      if (
        storedValue &&
        Buffer.byteLength(JSON.stringify(storedValue)) > 512 * 1024
      )
        throw new HttpError(
          413,
          "RESOURCE_TOO_LARGE",
          "Keep this item below 512 KiB",
        );
      const hash = createHash("sha256")
        .update(
          JSON.stringify(
            voided.length
              ? { method, kind, id, expected, value, voided }
              : { method, kind, id, expected, value },
          ),
        )
        .digest("hex");
      // A per-team transaction lock serializes identical retries, creation and CAS edits.
      const saved = await ctx.db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(${owner})::text`;
        const key = { teamNumber: owner, kind, id };
        const current = await tx.dashboardResource.findUnique({
          where: { teamNumber_kind_id: key },
        });
        if (current?.private && current.ownerId !== who.id) notFound();
        const authorizedWorkspace =
          kind === "picklist-workspaces" && value
            ? await authorizeWorkspaceWrite(
                tx,
                ctx,
                current,
                input(picklistWorkspaceSchema, value),
              )
            : null;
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
            ownerId: current?.ownerId ?? who.id,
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
          const existing =
            old.responses.length || next.responses.length || voided.length
              ? await responses(tx, owner, old)
              : [];
          const byId = new Map(existing.map((r) => [r.id, r]));
          const toVoid = new Set(voided);
          for (const r of next.responses) {
            const prior = byId.get(r.id);
            if (
              !prior ||
              JSON.stringify({ ...r, voided: false }) !==
                JSON.stringify({ ...prior, voided: false })
            )
              throw new HttpError(
                409,
                "IMMUTABLE_RESPONSE",
                "Existing answers and captured questions cannot be overwritten",
              );
            if (r.voided) toVoid.add(r.id);
          }
          for (const responseId of toVoid) {
            if (!byId.has(responseId)) notFound("Response not found");
          }
          // Move embedded legacy rows without changing their captured answers.
          for (const r of old.responses)
            await writeResponse(tx, owner, {
              ...byId.get(r.id)!,
              ...(toVoid.has(r.id) ? { voided: true } : {}),
            });
          for (const responseId of toVoid)
            if (!old.responses.some((r) => r.id === responseId))
              await writeResponse(tx, owner, {
                ...byId.get(responseId)!,
                voided: true,
              });
        }
        if (
          kind === "forms" &&
          !current &&
          value &&
          (input(formSchema, value).responses.length || voided.length)
        )
          throw new HttpError(
            400,
            "INVALID_RESPONSE",
            "Create a definition without responses",
          );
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
        if (kind === "live-drafts") {
          if (deleting)
            throw new HttpError(
              400,
              "INVALID_REQUEST",
              "Reset the draft instead of deleting it",
            );
          const draft = input(liveDraftSchema, value);
          if (draft.id !== draft.eventId)
            throw new HttpError(
              400,
              "INVALID_EVENT",
              "Draft must be keyed by tournament",
            );
          const roster = await tx.teamTournament.findMany({
            where: { tournamentKey: draft.eventId },
            select: { teamNumber: true },
          });
          const allowed = new Set(roster.map(({ teamNumber }) => teamNumber));
          if (!allowed.has(owner))
            throw new HttpError(
              403,
              "EVENT_REQUIRED",
              "Your team must attend this tournament",
            );
          if (
            [
              ...draft.baseline,
              ...(draft.qualificationOrder ?? []),
              ...draft.actions.flatMap((action) =>
                "team" in action ? [action.team] : [],
              ),
              ...(draft.backups?.first ?? []),
              ...(draft.backups?.second ?? []),
            ].some((number) => !allowed.has(number))
          )
            throw new HttpError(
              400,
              "INVALID_TEAM",
              "Only event roster teams can enter the draft",
            );
        }
        if (kind === "watch-groups" || kind === "match-briefs") {
          if (deleting)
            throw new HttpError(
              400,
              "INVALID_REQUEST",
              "Publish an empty revision to clear this item",
            );
          const item =
            kind === "watch-groups"
              ? input(watchGroupsSchema, value)
              : input(matchBriefSchema, value);
          const roster = await tx.teamTournament.findMany({
            where: { tournamentKey: item.eventId },
            select: { teamNumber: true },
          });
          const allowed = new Set(roster.map(({ teamNumber }) => teamNumber));
          if (!allowed.has(owner))
            throw new HttpError(
              403,
              "EVENT_REQUIRED",
              "Your team must attend this tournament",
            );
          if ("groups" in item) {
            if (
              item.id !== item.eventId ||
              item.groups.some((group) =>
                group.teams.some((number) => !allowed.has(number)),
              )
            )
              throw new HttpError(
                400,
                "INVALID_EVENT",
                "Watch groups must be from this event",
              );
          } else {
            if (item.id !== item.eventId + ":" + item.matchKey)
              throw new HttpError(
                400,
                "INVALID_MATCH",
                "Brief must be keyed by event and match",
              );
            const ownSlot = await tx.teamMatchData.findFirst({
              where: {
                teamNumber: owner,
                tournamentKey: item.eventId,
                OR: [
                  { matchKey: item.matchKey },
                  { key: { startsWith: item.matchKey + "_" } },
                ],
                matchType: { not: "PRACTICE" },
              },
              select: { matchKey: true, alliance: true },
            });
            if (!ownSlot?.matchKey || !ownSlot.alliance)
              throw new HttpError(
                403,
                "MATCH_REQUIRED",
                "Only teams in this match may publish a brief",
              );
            const slots = await tx.teamMatchData.findMany({
              where: { matchKey: ownSlot.matchKey, alliance: ownSlot.alliance },
              select: { teamNumber: true },
            });
            const participants = new Set(
              slots.map((row) => String(row.teamNumber)),
            );
            if (
              Object.keys(item.brief.roles).some(
                (number) => !participants.has(number),
              )
            )
              throw new HttpError(
                400,
                "INVALID_TEAM",
                "Assign roles only to your official alliance",
              );
          }
        }
        const workspace = authorizedWorkspace
          ? await validatePicklistWorkspace(
              tx,
              ctx,
              authorizedWorkspace,
              current?.payload,
            )
          : null;
        const revision = randomUUID();
        const payload = (workspace ??
          storedValue ??
          current!.payload) as Prisma.InputJsonValue;
        const privateItem =
          kind === "strategies" && value && "private" in value
            ? value.private
            : false;
        if (kind === "strategies" && value && "matchKey" in value) {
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
      return new Reply(
        {
          ...record(
            kind === "forms" && !saved.deleted
              ? {
                  ...saved,
                  payload: await fullForm(ctx.db, owner, saved.payload),
                }
              : saved,
          ),
          ...(kind === "picklist-workspaces"
            ? workspaceAccessRecord(saved, ctx)
            : {}),
        },
        200,
        {
          ETag: '"' + saved.revision + '"',
        },
      );
    });
  }
}
