import type { Prisma, ReportEvidence } from "@lovat/db";

type Candidate = ReportEvidence & {
  uuid: string;
  auto: string;
  endgame: string;
  score: number | null;
};

export async function screenTournamentReports(
  tx: Prisma.TransactionClient,
  eventKey: string,
) {
  // The worker lazily loads the database in both service and batch mode.
  const { screeningPolicy, reportBonus, systemReasons } =
    await import("@lovat/db");
  const policy = screeningPolicy(eventKey);

  // Aggregate once in PostgreSQL. Don't transfer the raw event stream or notes.
  const candidates = await tx.$queryRaw<Candidate[]>`
    SELECT r.uuid, r."autoClimb" AS auto, r."endgameClimb" AS endgame,
      alliance.score, min(e.time) AS earliest, max(e.time) AS latest,
      count(*) FILTER (WHERE e.time > 0)::int AS activity,
      COALESCE(sum(e.points),0)::float8 AS points,
      COALESCE(sum(COALESCE(e.quantity,e.points))
        FILTER (WHERE e.action='STOP_SCORING'),0)::float8 AS scored
    FROM "ScoutReport" r
    JOIN "TeamMatchData" slot ON slot.key=r."teamMatchKey"
    JOIN "Match" m ON m.key=slot."matchKey" AND m.status='COMPLETED'
    LEFT JOIN "MatchAlliance" alliance
      ON alliance."matchKey"=m.key AND alliance.color=slot.alliance
    LEFT JOIN "Event" e ON e."scoutReportUuid"=r.uuid
    WHERE slot."tournamentKey"=${eventKey} AND slot."matchType" <> 'PRACTICE'
      AND r.training=false AND r.reliability='UNVERIFIED'
    GROUP BY r.uuid, alliance.score
  `;

  const ids = candidates
    .filter((row) => {
      const points = row.points + reportBonus(eventKey, row.auto, row.endgame);
      return systemReasons(policy, { ...row, points }, row.score).length > 0;
    })
    .map((r) => r.uuid);

  if (!ids.length) {
    return;
  }

  // Recheck state at write time. A reviewer can act during the aggregate query.
  const changed = await tx.scoutReport.updateMany({
    where: {
      uuid: { in: ids },
      training: false,
      reliability: "UNVERIFIED",
      teamMatchData: {
        tournamentKey: eventKey,
        matchType: { not: "PRACTICE" },
      },
    },
    data: { reliability: "FLAGGED_SYSTEM" },
  });
  if (changed.count > 0) {
    await tx.cachedAnalysis.deleteMany();
  }
}
