import type { Transaction } from "../../../platform/database.js";
import { fail } from "../../../platform/problem.js";

export const legacyTournamentKey = /^\d{4}[a-z0-9_-]{1,62}$/;

export async function allianceScope(
  tx: Transaction,
  eventId: string,
  teamNumber: number,
  write: boolean,
) {
  const mapping = await tx.appResourceMapping.findUnique({
    where: { id: eventId },
  });
  const tournamentKey = mapping?.kind === "event" ? mapping.legacyKey : eventId;
  if (!legacyTournamentKey.test(tournamentKey))
    fail(404, "resource_not_found", "Tournament not found.");
  const key = "scouting-alliances:" + tournamentKey;
  // The same lock is used across both transports and keyed by the canonical event.
  // Reads hold a shared lock so a membership change cannot partially affect a snapshot.
  if (write)
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;
  else
    await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${key}, 0))::text`;

  const event = await tx.tournament.findUnique({
    where: { key: tournamentKey },
    select: {
      teams: {
        where: {
          team: {
            registeredTeam: { is: { emailVerified: true, teamApproved: true } },
          },
        },
        select: { teamNumber: true, team: { select: { name: true } } },
        orderBy: { teamNumber: "asc" },
        take: 1001,
      },
    },
  });
  if (!event) fail(404, "resource_not_found", "Tournament not found.");
  if (event.teams.length > 1000) fail(503, "projection_too_large");
  const roster = new Map(
    event.teams.map(({ teamNumber, team }) => [teamNumber, team.name]),
  );
  if (!roster.has(teamNumber))
    fail(
      403,
      "event_membership_required",
      "Your verified Lovat team must be registered at this tournament.",
    );
  const [members, available] = await Promise.all([
    tx.scoutingAllianceMember.findMany({
      where: { tournamentKey, teamNumber: { in: [...roster.keys()] } },
      select: { teamNumber: true, allianceId: true },
    }),
    tx.scoutingAllianceAvailability.findMany({
      where: { tournamentKey, teamNumber: { in: [...roster.keys()] } },
      select: { teamNumber: true, looking: true, note: true, contact: true },
    }),
  ]);
  const membership = new Map(
    members.map(({ teamNumber, allianceId }) => [teamNumber, allianceId]),
  );
  const availability = new Map(
    available.map(({ teamNumber, ...details }) => [teamNumber, details]),
  );
  return { tournamentKey, teamNumber, roster, membership, availability };
}

export type AllianceScope = Awaited<ReturnType<typeof allianceScope>>;
export function discoverable(scope: AllianceScope, allianceId: string) {
  return [...scope.membership.values()].includes(allianceId);
}
