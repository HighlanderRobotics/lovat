import { Prisma } from "@lovat/db";
import type { OperationOutput } from "@lovat/contracts";
import type { Transaction } from "../../../platform/database.js";
import { fail } from "../../../platform/problem.js";
import { stationFields } from "../../../../services/collection.js";
import { stations } from "../shift-plan.js";

type AllianceState = OperationOutput<"scouting.alliance.get">;
type Slots<T> = Record<(typeof stations)[number], T[]>;
const slots = <T>(): Slots<T> => ({
  R1: [],
  R2: [],
  R3: [],
  B1: [],
  B2: [],
  B3: [],
});

export async function partnerShifts(
  tx: Transaction,
  tournamentKey: string,
  partners: number[],
): Promise<AllianceState["partnerShifts"]> {
  if (!partners.length) return [];
  const scouter = { select: { name: true, sourceTeamNumber: true } };
  const rows = await tx.scouterScheduleShift.findMany({
    where: { tournamentKey, sourceTeamNumber: { in: partners } },
    select: {
      sourceTeamNumber: true,
      startMatchOrdinalNumber: true,
      endMatchOrdinalNumber: true,
      team1: scouter,
      team2: scouter,
      team3: scouter,
      team4: scouter,
      team5: scouter,
      team6: scouter,
    },
    orderBy: [
      { startMatchOrdinalNumber: "asc" },
      { sourceTeamNumber: "asc" },
      { uuid: "asc" },
    ],
    take: 1001,
  });
  if (rows.length > 1000) fail(503, "projection_too_large");
  return rows.flatMap((row) => {
    if (
      row.startMatchOrdinalNumber <= 0 ||
      row.endMatchOrdinalNumber < row.startMatchOrdinalNumber
    )
      return [];
    const assigned = slots<string>();
    for (const [i, station] of stations.entries()) {
      assigned[station] = row[stationFields[i]!]
        // Do not leak a cross-team scouter if a legacy relation is inconsistent.
        .filter((s) => s.sourceTeamNumber === row.sourceTeamNumber)
        .map((s) => s.name?.trim().slice(0, 120) || "Scouter")
        .sort()
        .slice(0, 100);
    }
    return [
      {
        teamNumber: row.sourceTeamNumber,
        startOrdinal: row.startMatchOrdinalNumber,
        endOrdinal: row.endMatchOrdinalNumber,
        slots: assigned,
      },
    ];
  });
}

export async function allianceCoverage(
  tx: Transaction,
  tournamentKey: string,
  members: number[],
): Promise<AllianceState["coverage"]> {
  if (!members.length) return [];
  const rows = await tx.$queryRaw<
    {
      ordinal: number;
      alliance: "RED" | "BLUE";
      station: number;
      contributors: number[];
    }[]
  >(Prisma.sql`
    WITH event_slots AS (
      SELECT "key", "matchNumber", "matchType", "alliance", "station"
      FROM "TeamMatchData"
      WHERE "tournamentKey" = ${tournamentKey} AND "matchType" <> 'PRACTICE'
    ),
    quals AS (
      SELECT COALESCE(MAX("matchNumber") FILTER (WHERE "matchType" = 'QUALIFICATION'), 0) AS last
      FROM event_slots
    ),
    received AS (
      SELECT e."key", s."sourceTeamNumber"
      FROM event_slots e
      JOIN "ScoutReport" r ON r."teamMatchKey" = e."key" AND NOT r."training"
      JOIN "Scouter" s ON s.uuid = r."scouterUuid" AND s."sourceTeamNumber" IN (${Prisma.join(members)})
      LEFT JOIN "ScoutReportInProgress" ip ON ip."finalizedReportUuid" = r.uuid
      WHERE r."submittedAt" IS NOT NULL OR ip."submittedAt" IS NOT NULL OR ip."finalizedReportUuid" IS NULL
      UNION
      SELECT e."key", s."sourceTeamNumber"
      FROM event_slots e
      JOIN "GameReport" r ON r."teamMatchKey" = e."key" AND NOT r."training"
      JOIN "Scouter" s ON s.uuid = r."scouterUuid" AND s."sourceTeamNumber" IN (${Prisma.join(members)})
    )
    SELECT
      (e."matchNumber" + CASE WHEN e."matchType" = 'ELIMINATION' THEN q.last ELSE 0 END)::int AS ordinal,
      e."alliance", e."station",
      ARRAY_AGG(DISTINCT r."sourceTeamNumber" ORDER BY r."sourceTeamNumber") AS contributors
    FROM event_slots e
    JOIN received r ON r."key" = e."key"
    CROSS JOIN quals q
    WHERE e."alliance" IS NOT NULL AND e."station" BETWEEN 1 AND 3
      AND e."matchNumber" > 0 AND (e."matchType" = 'QUALIFICATION' OR q.last > 0)
    GROUP BY ordinal, e."alliance", e."station" ORDER BY ordinal, e."alliance", e."station"
    LIMIT 6001
  `);
  if (rows.length > 6000) fail(503, "projection_too_large");
  const grouped = new Map<number, Slots<number>>();
  for (const row of rows) {
    const station =
      stations[(row.alliance === "RED" ? 0 : 3) + row.station - 1]!;
    const current = grouped.get(row.ordinal) ?? slots<number>();
    current[station] = row.contributors;
    grouped.set(row.ordinal, current);
  }
  if (grouped.size > 1000) fail(503, "projection_too_large");
  return [...grouped].map(([ordinal, stations]) => ({ ordinal, stations }));
}
