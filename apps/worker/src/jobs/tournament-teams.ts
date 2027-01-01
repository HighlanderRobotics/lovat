import { participantResolver, ensureEventRobot, type PrismaClient } from "@lovat/db";
import type { createTbaClient } from "../providers/tba";
import {
  saveHeaders,
  savedHeaders,
  saveSeasonTeam,
  validateTarget,
} from "./shared";

type Dependencies = {
  db: PrismaClient;
  tba: Pick<
    ReturnType<typeof createTbaClient>,
    "getTournamentTeams" | "getMatchEvent"
  >;
};

export async function importTournamentTeams(
  eventKey: string,
  dependencies?: Dependencies,
) {
  validateTarget(eventKey);

  const { db, tba } = dependencies ?? {
    db: (await import("../db")).db,
    tba: (await import("../tba")).tba,
  };
  const tournament = await db.tournament.findUniqueOrThrow({
    where: { key: eventKey },
  });

  if (tournament.seasonYear === null)
    throw new Error("Import tournament season metadata first");

  const resourceKey = `event/${eventKey}/teams/simple`;
  // Each consumer tracks the metadata version applied to its own records.
  const metadataKey = `${resourceKey}?dependency=event`;

  const [saved, savedMetadata, event] = await Promise.all([
    savedHeaders(db, resourceKey),
    savedHeaders(db, metadataKey),
    tba.getMatchEvent(eventKey),
  ]);

  if (!event.modified || event.data.key !== eventKey)
    throw new Error("Expected fresh tournament metadata");

  const fetched = await tba.getTournamentTeams(
    eventKey,
    event.etag && event.etag === savedMetadata?.etag ? (saved ?? {}) : {},
  );

  if (!fetched.modified) return;

  const resolveParticipant = participantResolver(event.data.remap_teams ?? {});

  await db.$transaction(
    async (tx) => {
      const numbers: number[] = [];

      for (const team of fetched.data) {
        const { teamNumber, alias } = resolveParticipant(team.key);
        const key = "frc" + teamNumber;
        if (alias) {
          // Temporary numeric identifiers must not overwrite global identities.
          await tx.team.upsert({
            where: { number: teamNumber },
            update: {},
            create: { number: teamNumber, name: "Team " + teamNumber },
          });
        } else {
          await saveSeasonTeam(
            tx,
            { ...team, key, team_number: teamNumber },
            tournament.seasonYear!,
          );
        }
        await ensureEventRobot(tx, eventKey, teamNumber, alias);

        await tx.teamTournament.upsert({
          where: {
            teamNumber_tournamentKey: { teamNumber, tournamentKey: eventKey },
          },
          update: {},
          create: { teamNumber, tournamentKey: eventKey },
        });

        numbers.push(teamNumber);
      }

      // Roster corrections do not touch match slots or scouting reports.
      await tx.teamTournament.deleteMany({
        where: { tournamentKey: eventKey, teamNumber: { notIn: numbers } },
      });

      await saveHeaders(tx, resourceKey, fetched);
      await saveHeaders(tx, metadataKey, event);
    },
    { timeout: 60_000 },
  );
}
