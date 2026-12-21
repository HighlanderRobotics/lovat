import type { OperationInput } from "@lovat/contracts";
import type { Transaction } from "../../../platform/database.js";
import { fail } from "../../../platform/problem.js";
import { discoverable, type AllianceScope } from "./scope.js";

export type AllianceAction = OperationInput<"scouting.alliance.update">;

function normalize(text?: string | null) {
  return text?.trim() || null;
}

export async function applyAllianceAction(
  tx: Transaction,
  scope: AllianceScope,
  action: AllianceAction,
) {
  const { tournamentKey, teamNumber, membership, roster } = scope;
  const current = membership.get(teamNumber);
  const self = { tournamentKey, teamNumber };

  async function enroll(number: number, allianceId: string) {
    // This key enforces one alliance per team per tournament even if another writer is added.
    await tx.scoutingAllianceMember.create({
      data: { tournamentKey, teamNumber: number, allianceId },
    });
    await tx.scoutingAlliancePending.deleteMany({
      where: { tournamentKey, teamNumber: number },
    });
    await tx.scoutingAllianceAvailability.updateMany({
      where: { tournamentKey, teamNumber: number },
      data: { looking: false },
    });
  }

  async function pending(
    allianceId: string,
    number: number,
    kind: "invite" | "request",
  ) {
    const unique = { allianceId, teamNumber: number, kind };
    await tx.scoutingAlliancePending.upsert({
      where: { allianceId_teamNumber_kind: unique },
      create: { ...unique, tournamentKey },
      update: {},
    });
  }

  switch (action.action) {
    case "availability": {
      const settings = {
        looking: action.looking,
        ...(action.note !== undefined && { note: normalize(action.note) }),
        ...(action.contact !== undefined && {
          contact: normalize(action.contact),
        }),
      };
      await tx.scoutingAllianceAvailability.upsert({
        where: { tournamentKey_teamNumber: self },
        create: { ...self, ...settings },
        update: settings,
      });
      return;
    }
    case "create": {
      if (current) return;
      const alliance = await tx.scoutingAlliance.create({
        data: { tournamentKey },
      });
      await enroll(teamNumber, alliance.id);
      // Creating an alliance from a listing should preserve that listing.
      if (scope.availability.get(teamNumber)?.looking)
        await tx.scoutingAllianceAvailability.updateMany({
          where: self,
          data: { looking: true },
        });
      return;
    }
    case "leave": {
      if (!current) return;
      await tx.scoutingAllianceMember.deleteMany({ where: self });
      await tx.scoutingAllianceAvailability.updateMany({
        where: self,
        data: { looking: false, note: null, contact: null },
      });
      // The alliance has no permanent owner; only leaving as the last member closes it.
      await tx.scoutingAlliance.deleteMany({
        where: { id: current, tournamentKey, members: { none: {} } },
      });
      return;
    }
    case "invite": {
      if (!current)
        fail(409, "alliance_required", "Create or join an alliance first.");
      if (!roster.has(action.teamNumber) || action.teamNumber === teamNumber)
        fail(
          404,
          "resource_not_found",
          "Team is not eligible at this tournament.",
        );
      if (membership.has(action.teamNumber))
        fail(
          409,
          "already_in_alliance",
          "That team is already in a scouting alliance.",
        );
      await pending(current, action.teamNumber, "invite");
      return;
    }
    case "request": {
      if (current)
        fail(
          409,
          "already_in_alliance",
          "Leave your current alliance before joining another.",
        );
      if (!discoverable(scope, action.allianceId))
        fail(
          404,
          "resource_not_found",
          "This alliance is no longer available.",
        );
      await pending(action.allianceId, teamNumber, "request");
      return;
    }
    case "accept":
    case "decline": {
      const row = await tx.scoutingAlliancePending.findFirst({
        where: {
          id: action.pendingId,
          tournamentKey,
          OR: [{ teamNumber }, ...(current ? [{ allianceId: current }] : [])],
        },
      });
      if (!row || !roster.has(row.teamNumber))
        fail(
          404,
          "resource_not_found",
          "Invitation or request is no longer available.",
        );
      const incoming =
        row.kind === "invite"
          ? row.teamNumber === teamNumber
          : current === row.allianceId;
      if (action.action === "decline") {
        await tx.scoutingAlliancePending.deleteMany({
          where: { id: row.id, tournamentKey },
        });
        return;
      }
      if (!incoming)
        fail(403, "permission_denied", "Only the recipient can accept this.");
      if (![...membership.values()].includes(row.allianceId))
        fail(
          404,
          "resource_not_found",
          "This alliance is no longer available.",
        );
      if (membership.has(row.teamNumber))
        fail(
          409,
          "already_in_alliance",
          "This team is already in a scouting alliance.",
        );
      await enroll(row.teamNumber, row.allianceId);
    }
  }
}
