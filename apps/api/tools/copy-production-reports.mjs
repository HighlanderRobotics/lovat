import { createDb } from "@lovat/db";
import { createHash } from "node:crypto";

const teamNumber = Number(process.env.LOVAT_COPY_SOURCE_TEAM);
const eventKey = process.env.LOVAT_COPY_EVENT;
const sourceUrl = new URL(process.env.LOVAT_PRODUCTION_READ_URL ?? "");
const targetUrl = new URL(process.env.DATABASE_URL ?? "");
if (
  process.env.LOVAT_COPY_ENVIRONMENT !== "staging" ||
  teamNumber !== 8033 ||
  eventKey !== "2026casnf" ||
  `${sourceUrl.hostname}:${sourceUrl.port}` ===
    `${targetUrl.hostname}:${targetUrl.port}`
)
  throw new Error(
    "Use the verified team 8033 / 2026casnf staging copy launcher",
  );
sourceUrl.searchParams.set("options", "-c default_transaction_read_only=on");
const source = createDb(sourceUrl.href, {
  maxConnections: 2,
  statementTimeoutMs: 10000,
});
const target = createDb(targetUrl.href, {
  maxConnections: 2,
  statementTimeoutMs: 10000,
});
const where = {
  training: false,
  scouter: { sourceTeamNumber: teamNumber },
  teamMatchData: { tournamentKey: eventKey },
};
let copied = 0,
  skipped = 0,
  eventCount = 0;
try {
  const readOnly = await source.$queryRaw`SHOW default_transaction_read_only`;
  if (readOnly[0]?.default_transaction_read_only !== "on")
    throw new Error("Production must be read only");
  const references = await source.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    return tx.scoutReport.findMany({
      where,
      select: {
        uuid: true,
        teamMatchKey: true,
        scouterUuid: true,
        teamMatchData: {
          select: { teamNumber: true, matchNumber: true, matchType: true },
        },
      },
      orderBy: { uuid: "asc" },
      take: 10001,
    });
  });
  if (!references.length || references.length > 10000)
    throw new Error("Expected a bounded nonempty event dataset");
  const slots = await target.teamMatchData.findMany({
    where: { tournamentKey: eventKey },
    select: { key: true, teamNumber: true, matchNumber: true, matchType: true },
  });
  const slotMap = new Map();
  for (const ref of references) {
    const match =
      slots.find((slot) => slot.key === ref.teamMatchKey) ??
      slots.find(
        (slot) =>
          slot.teamNumber === ref.teamMatchData.teamNumber &&
          slot.matchNumber === ref.teamMatchData.matchNumber &&
          slot.matchType === ref.teamMatchData.matchType,
      );
    if (!match) {
      console.log(
        JSON.stringify({
          missingSlot: true,
          team: ref.teamMatchData.teamNumber,
          matchType: ref.teamMatchData.matchType,
          matchNumber: ref.teamMatchData.matchNumber,
        }),
      );
      throw new Error("Import the required event slots before copying");
    }
    slotMap.set(ref.teamMatchKey, match.key);
  }
  const scouts = await target.scouter.findMany({
    where: { uuid: { in: [...new Set(references.map((r) => r.scouterUuid))] } },
    select: { uuid: true, sourceTeamNumber: true },
  });
  if (scouts.some((s) => s.sourceTeamNumber !== teamNumber))
    throw new Error("Scouter ownership collision");
  const existing = await target.scoutReport.findMany({
    where: { uuid: { in: references.map((r) => r.uuid) } },
    select: {
      uuid: true,
      teamMatchKey: true,
      scouter: { select: { sourceTeamNumber: true } },
    },
  });
  if (
    existing.some(
      (r) =>
        r.scouter.sourceTeamNumber !== teamNumber ||
        !slots.some((s) => s.key === r.teamMatchKey),
    )
  )
    throw new Error("Report ownership collision");
  if (process.env.LOVAT_COPY_DRY_RUN === "true") {
    console.log(
      JSON.stringify({
        dryRun: true,
        sourceReadOnly: true,
        sourceTeam: teamNumber,
        event: eventKey,
        sourceReports: references.length,
        alreadyPresent: existing.length,
      }),
    );
    process.exitCode = 0;
  } else {
    const existingIds = new Set(existing.map((r) => r.uuid));
    const needed = references.filter((r) => !existingIds.has(r.uuid));
    skipped = existing.length;
    for (let offset = 0; offset < needed.length; offset += 25) {
      const ids = needed.slice(offset, offset + 25).map((r) => r.uuid);
      const batch = await source.$transaction(async (tx) => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        return tx.scoutReport.findMany({
          where: { ...where, uuid: { in: ids } },
          include: { events: true, scouter: true },
        });
      });
      if (batch.length !== ids.length)
        throw new Error("Source reports changed; retry the copy");
      await target.$transaction(
        async (tx) => {
          for (const row of batch) {
            const { scouter, events, trainingSessionUuid, ...report } = row;
            await tx.scouter.upsert({
              where: { uuid: scouter.uuid },
              update: {},
              create: {
                uuid: scouter.uuid,
                name: scouter.name,
                sourceTeamNumber: teamNumber,
                strikes: scouter.strikes,
                scouterReliability: scouter.scouterReliability,
                archived: scouter.archived,
              },
            });
            await tx.scoutReport.create({
              data: {
                ...report,
                trainingSessionUuid: null,
                teamMatchKey: slotMap.get(row.teamMatchKey),
                events: {
                  createMany: {
                    data: events.map(({ scoutReportUuid, ...event }) => event),
                  },
                },
              },
            });
          }
        },
        { timeout: 60000 },
      );
      copied += batch.length;
      eventCount += batch.reduce((n, r) => n + r.events.length, 0);
    }
    // Retain the earlier synthetic examples as training fixtures, outside normal analysis.
    const demoUuid = (name) => {
      const h = createHash("sha256")
        .update("lovat-rewrite-demo-v1:" + name)
        .digest("hex");
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
    };
    const demoSlots = slots
      .filter((s) => s.matchType === "QUALIFICATION")
      .sort(
        (a, b) => a.matchNumber - b.matchNumber || a.teamNumber - b.teamNumber,
      )
      .slice(0, 36);
    const archived = await target.scoutReport.updateMany({
      where: {
        uuid: { in: demoSlots.map((s) => demoUuid("report:" + s.key)) },
        training: false,
        notes: { startsWith: "EXAMPLE DATA" },
        scouter: { sourceTeamNumber: teamNumber },
        teamMatchData: { tournamentKey: eventKey },
      },
      data: { training: true },
    });
    const affected = [
      ...new Set(references.map((r) => r.teamMatchData.teamNumber)),
    ];
    if (copied || archived.count)
      for (const number of affected)
        await target.analysisRevision.upsert({
          where: { teamNumber: number },
          create: { teamNumber: number, revision: 1n },
          update: { revision: { increment: 1n } },
        });
    console.log(
      JSON.stringify({
        environment: "staging",
        sourceReadOnly: true,
        sourceTeam: teamNumber,
        event: eventKey,
        sourceReports: references.length,
        copied,
        skipped,
        copiedEvents: eventCount,
        examplesMovedToTraining: archived.count,
      }),
    );
  }
} catch (error) {
  console.error(
    JSON.stringify({
      error: "Production report copy failed",
      code: typeof error?.code === "string" ? error.code : "COPY_FAILED",
      copied,
      skipped,
    }),
  );
  process.exitCode = 1;
} finally {
  await source.$disconnect();
  await target.$disconnect();
}
