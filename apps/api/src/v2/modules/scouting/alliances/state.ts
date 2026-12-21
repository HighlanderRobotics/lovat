import type { OperationOutput } from "@lovat/contracts";
import type { Transaction } from "../../../platform/database.js";
import { fail } from "../../../platform/problem.js";
import { allianceCoverage, partnerShifts } from "./schedule.js";
import type { AllianceScope } from "./scope.js";

export async function allianceState(
  tx: Transaction,
  scope: AllianceScope,
): Promise<OperationOutput<"scouting.alliance.get">> {
  const { tournamentKey, teamNumber, roster, membership, availability } = scope;
  const current = membership.get(teamNumber);
  const groups = new Map<string, number[]>();
  for (const [team, alliance] of membership) {
    if (!groups.has(alliance)) groups.set(alliance, []);
    groups.get(alliance)!.push(team);
  }
  for (const members of groups.values()) members.sort((a, b) => a - b);
  const members = current ? groups.get(current)! : [];
  const [rows, shifts, coverage] = await Promise.all([
    tx.scoutingAlliancePending.findMany({
      where: {
        tournamentKey,
        OR: [{ teamNumber }, ...(current ? [{ allianceId: current }] : [])],
      },
      select: { id: true, allianceId: true, teamNumber: true, kind: true },
      orderBy: { id: "asc" },
      take: 2001,
    }),
    partnerShifts(
      tx,
      tournamentKey,
      members.filter((number) => number !== teamNumber),
    ),
    allianceCoverage(tx, tournamentKey, members),
  ]);
  if (rows.length > 2000) fail(503, "projection_too_large");
  const pending = rows.flatMap((row) => {
    // The recipient needs a team label even for a private, direct invitation.
    const counterpart =
      row.teamNumber === teamNumber
        ? groups.get(row.allianceId)?.[0]
        : row.teamNumber;
    if (!counterpart || !roster.has(counterpart) || !groups.has(row.allianceId))
      return [];
    const direction = (
      row.kind === "invite"
        ? row.teamNumber === teamNumber
        : row.allianceId === current
    )
      ? ("incoming" as const)
      : ("outgoing" as const);
    return [
      {
        id: row.id,
        allianceId: row.allianceId,
        teamNumber: counterpart,
        kind: row.kind,
        direction,
      },
    ];
  });
  const pendingTeams = new Set(pending.map((row) => row.teamNumber));
  const noAvailability = { looking: false, note: null, contact: null };
  const teams = [...roster]
    .flatMap(([number, name]) => {
      if (number === teamNumber) return [];
      const id = membership.get(number);
      const partner = !!current && id === current;
      const entry = availability.get(number) ?? noAvailability;
      if (!current && !entry.looking && !id && !pendingTeams.has(number))
        return [];
      return [
        {
          teamNumber: number,
          name,
          looking: entry.looking,
          note: entry.looking || partner ? entry.note : null,
          contact: partner ? entry.contact : null,
          allianceId: id ?? null,
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(b.looking) - Number(a.looking) || a.teamNumber - b.teamNumber,
    );
  return {
    ownTeamNumber: teamNumber,
    availability: availability.get(teamNumber) ?? noAvailability,
    alliance: current ? { id: current, members } : null,
    teams,
    pending,
    partnerShifts: shifts,
    coverage,
  };
}
