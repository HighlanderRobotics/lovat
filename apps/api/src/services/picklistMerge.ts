import { randomUUID } from "node:crypto";
import {
  partnerMergeProposalSchema,
  partnerMergeApprovalSchema,
  type PartnerMergeProposal,
} from "@lovat/api/dashboard";
import { z } from "zod";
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

const kind = "partner-picklist-merges";
const path = "/v1/manager/picklist-merges";
type Tx = Prisma.TransactionClient;
type Proposal = PartnerMergeProposal & {
  allianceId: string;
  acceptedListId?: string;
};
function parse(value: unknown): Proposal {
  const meta = z
    .object({ allianceId: z.string(), acceptedListId: z.string().optional() })
    .parse(value);
  const proposal = partnerMergeProposalSchema.parse(
    Object.fromEntries(
      Object.entries(value as object).filter(
        ([key]) => key !== "allianceId" && key !== "acceptedListId",
      ),
    ),
  );
  return { ...proposal, ...meta };
}
async function group(tx: Tx, eventId: string, own: number) {
  const member = await tx.scoutingAllianceMember.findUnique({
    where: {
      tournamentKey_teamNumber: { tournamentKey: eventId, teamNumber: own },
    },
  });
  if (!member)
    throw new HttpError(
      403,
      "ALLIANCE_REQUIRED",
      "Join a scouting alliance at this tournament first",
    );
  return member.allianceId;
}
async function lockMembership(tx: Tx, eventId: string, teams: number[]) {
  // Row locks remain held through acceptance, so a concurrent departure cannot
  // authorize a stale proposal. Lock in one deterministic order.
  await tx.$queryRaw`SELECT "teamNumber" FROM "ScoutingAllianceMember" WHERE "tournamentKey" = ${eventId} AND "teamNumber" IN (${teams[0]}, ${teams[1]}) ORDER BY "teamNumber" FOR SHARE`;
}
async function roster(tx: Tx, eventId: string, numbers: number[]) {
  const entries = await tx.teamTournament.findMany({
    where: { tournamentKey: eventId, teamNumber: { in: numbers } },
    select: { teamNumber: true },
  });
  if (entries.length !== new Set(numbers).size)
    throw new HttpError(
      400,
      "INVALID_TEAM",
      "Ranked teams must belong to the tournament roster",
    );
}
export function mergeRankOrders(first: number[], second: number[]) {
  const teams = [...new Set([...first, ...second])];
  // Compare exact cross-products to avoid floating-point tie drift.
  const a = new Map(first.map((n, i) => [n, i]));
  const b = new Map(second.map((n, i) => [n, i]));
  const score = (n: number) =>
    (a.get(n) ?? first.length) * Math.max(1, second.length) +
    (b.get(n) ?? second.length) * Math.max(1, first.length);
  return teams.sort((x, y) => score(x) - score(y) || x - y);
}
function ensureLead(ctx: Context) {
  writable(ctx);
  return team(ctx);
}
export function registerPicklistMerge(router: ServiceRouter) {
  router.add("GET", path, "lead", async (ctx) => {
    const own = ensureLead(ctx);
    const eventId = input(z.string().min(1).max(128), ctx.query.eventId);
    return ctx.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "teamNumber" FROM "ScoutingAllianceMember" WHERE "tournamentKey" = ${eventId} AND "allianceId" = (SELECT "allianceId" FROM "ScoutingAllianceMember" WHERE "tournamentKey" = ${eventId} AND "teamNumber" = ${own}) ORDER BY "teamNumber" FOR SHARE`;
      const allianceId = await group(tx, eventId, own);
      const members = await tx.scoutingAllianceMember.findMany({
        where: { tournamentKey: eventId, allianceId },
        select: { teamNumber: true },
      });
      const rosterMembers = await tx.teamTournament.findMany({
        where: {
          tournamentKey: eventId,
          teamNumber: { in: members.map((row) => row.teamNumber) },
        },
        select: { teamNumber: true },
      });
      const numbers = rosterMembers.map((row) => row.teamNumber);
      if (!numbers.includes(own))
        throw new HttpError(
          403,
          "EVENT_REQUIRED",
          "Your team must attend this tournament",
        );
      const rows = await tx.dashboardResource.findMany({
        where: {
          kind,
          teamNumber: { in: numbers },
          deleted: false,
          AND: [
            { payload: { path: ["eventId"], equals: eventId } },
            {
              OR: [
                { teamNumber: own },
                { payload: { path: ["recipientTeam"], equals: own } },
              ],
            },
          ],
        },
        orderBy: { updatedAt: "desc" },
        take: 100,
      });
      return {
        partners: numbers.filter((number) => number !== own),
        proposals: rows.flatMap((row) => {
          const proposal = parse(row.payload);
          if (
            proposal.allianceId !== allianceId ||
            !numbers.includes(proposal.recipientTeam) ||
            (row.teamNumber !== own && proposal.recipientTeam !== own)
          )
            return [];
          // Only the selected recipient and sender see the explicitly shared rank order.
          // The recipient's ranking is never returned to the sender.
          return [
            {
              id: row.id,
              senderTeam: row.teamNumber,
              recipientTeam: proposal.recipientTeam,
              name: proposal.name,
              revision: row.revision,
              teamCount: proposal.teams.length,
              teams: [...proposal.teams],
              accepted: !!proposal.acceptedListId,
            },
          ];
        }),
      };
    });
  });
  router.add("PUT", path + "/:id", "lead", async (ctx) => {
    const own = ensureLead(ctx);
    const proposal = input(partnerMergeProposalSchema, ctx.body);
    if (proposal.id !== ctx.params.id || proposal.recipientTeam === own)
      throw new HttpError(
        400,
        "INVALID_REQUEST",
        "Select another alliance team",
      );
    return ctx.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(${own})::text`;
      await lockMembership(tx, proposal.eventId, [own, proposal.recipientTeam]);
      const allianceId = await group(tx, proposal.eventId, own);
      if (
        (await group(tx, proposal.eventId, proposal.recipientTeam)) !==
        allianceId
      )
        notFound("Alliance partner not found");
      await roster(tx, proposal.eventId, [
        ...proposal.teams,
        own,
        proposal.recipientTeam,
      ]);
      const key = { kind, teamNumber: own, id: proposal.id };
      const existing = await tx.dashboardResource.findUnique({
        where: { teamNumber_kind_id: key },
      });
      if (existing) {
        const old = parse(existing.payload);
        const prior = partnerMergeProposalSchema.parse(
          Object.fromEntries(
            Object.entries(old).filter(
              ([key]) => key !== "allianceId" && key !== "acceptedListId",
            ),
          ),
        );
        if (
          old.allianceId !== allianceId ||
          JSON.stringify(prior) !== JSON.stringify(proposal)
        )
          throw new HttpError(
            409,
            "IDEMPOTENCY_MISMATCH",
            "Proposal identity is already used",
          );
        return { id: existing.id, revision: existing.revision };
      }
      const row = await tx.dashboardResource.create({
        data: {
          ...key,
          ownerId: user(ctx).id,
          private: true,
          payload: { ...proposal, allianceId },
          revision: randomUUID(),
        },
      });
      return { id: row.id, revision: row.revision };
    });
  });
  router.add("PUT", path + "/from/:sender/:id/accept", "lead", async (ctx) => {
    const own = ensureLead(ctx);
    const sender = input(z.coerce.number().int().positive(), ctx.params.sender);
    if (sender === own) notFound();
    const approval = input(partnerMergeApprovalSchema, ctx.body);
    const key = {
      kind,
      teamNumber: sender,
      id: input(z.string().uuid(), ctx.params.id),
    };
    return ctx.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(${sender})::text`;
      const row = await tx.dashboardResource.findUnique({
        where: { teamNumber_kind_id: key },
      });
      if (!row || row.deleted) notFound();
      const proposal = parse(row.payload);
      if (proposal.recipientTeam !== own) notFound();
      await lockMembership(tx, proposal.eventId, [own, sender]);
      const allianceId = await group(tx, proposal.eventId, own);
      if (
        allianceId !== proposal.allianceId ||
        (await group(tx, proposal.eventId, sender)) !== allianceId
      )
        notFound();
      if (proposal.acceptedListId)
        throw new HttpError(
          409,
          "ALREADY_ACCEPTED",
          "This proposal already created a merged picklist",
        );
      if (approval.revision !== row.revision)
        throw new HttpError(
          412,
          "REVISION_CONFLICT",
          "Reload the proposal before accepting",
        );
      await roster(tx, proposal.eventId, [
        ...proposal.teams,
        ...approval.teams,
        own,
        sender,
      ]);
      const list = await tx.mutablePicklist.create({
        data: {
          name: approval.name,
          teams: mergeRankOrders(proposal.teams, approval.teams),
          sourceTeamNumber: own,
          authorId: user(ctx).id,
          tournamentKey: proposal.eventId,
        },
      });
      await tx.dashboardResource.update({
        where: { teamNumber_kind_id: key },
        data: {
          payload: { ...proposal, acceptedListId: list.uuid },
          revision: randomUUID(),
        },
      });
      return { id: list.uuid };
    });
  });
}
