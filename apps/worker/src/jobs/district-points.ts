import { Prisma, type PrismaClient } from "@lovat/db";
import type { createTbaClient } from "../providers/tba";
import { TbaHttpError } from "../providers/tba";
import { savedHeaders, saveHeaders, validateTarget } from "./shared";
type Tba = ReturnType<typeof createTbaClient>;

// New endpoint support varies by season. A provider 404 is unavailable, not
// evidence that a team failed to qualify. Leave any previously verified snapshot.
function absent(error: unknown) {
  if (error instanceof TbaHttpError && error.status === 404) return null;
  throw error;
}

export async function importDistrictPoints(
  districtKey: string,
  dependencies: {
    db: PrismaClient;
    tba: Pick<Tba, "getDistrictRankings" | "getDistrictAdvancement">;
  },
) {
  validateTarget(districtKey);
  const { db, tba } = dependencies;
  const district = await db.districtSeason.findUniqueOrThrow({
    where: { key: districtKey },
    select: { seasonYear: true },
  });
  if (!districtKey.startsWith(String(district.seasonYear)))
    throw new Error("District season mismatch");
  const rankingsKey = `district/${districtKey}/rankings`;
  const advancementKey = `district/${districtKey}/advancement`;

  // Commit independently: an advancement outage must not discard current points.
  const rankings = await tba
    .getDistrictRankings(
      districtKey,
      (await savedHeaders(db, rankingsKey)) ?? {},
    )
    .catch(absent);
  if (rankings?.modified) {
    if (
      rankings.data?.some((row) =>
        row.event_points.some(
          (event) => !event.event_key.startsWith(String(district.seasonYear)),
        ),
      )
    )
      throw new Error("District event contribution season mismatch");
    await db.$transaction(async (tx) => {
      await tx.districtSeason.update({
        where: { key: districtKey },
        data: {
          pointsRankings: rankings.data ?? Prisma.DbNull,
          pointsRankingsUpdatedAt: new Date(),
        },
      });
      await saveHeaders(tx, rankingsKey, rankings);
    });
  }
  const advancement = await tba
    .getDistrictAdvancement(
      districtKey,
      (await savedHeaders(db, advancementKey)) ?? {},
    )
    .catch(absent);
  if (advancement?.modified) {
    await db.$transaction(async (tx) => {
      await tx.districtSeason.update({
        where: { key: districtKey },
        data: {
          advancement: advancement.data ?? Prisma.DbNull,
          advancementUpdatedAt: new Date(),
        },
      });
      await saveHeaders(tx, advancementKey, advancement);
    });
  }
}

export async function importEventDistrictPoints(
  eventKey: string,
  dependencies: { db: PrismaClient; tba: Pick<Tba, "getEventDistrictPoints"> },
) {
  validateTarget(eventKey);
  const { db, tba } = dependencies;
  const event = await db.tournament.findUniqueOrThrow({
    where: { key: eventKey },
    select: { districtSeasonKey: true },
  });
  if (!event.districtSeasonKey) return;
  const resource = `event/${eventKey}/district_points`;
  const fetched = await tba
    .getEventDistrictPoints(eventKey, (await savedHeaders(db, resource)) ?? {})
    .catch(absent);
  if (!fetched?.modified) return;
  await db.$transaction(async (tx) => {
    await tx.tournament.update({
      where: { key: eventKey },
      data: {
        districtPoints: fetched.data ?? Prisma.DbNull,
        districtPointsUpdatedAt: new Date(),
      },
    });
    await saveHeaders(tx, resource, fetched);
  });
}
