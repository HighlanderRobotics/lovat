import { createDb } from "@lovat/db";
import { createHash } from "node:crypto";
const sourceUrl = new URL(process.env.LOVAT_PRODUCTION_READ_URL ?? ""),
  targetUrl = new URL(process.env.DATABASE_URL ?? "");
if (
  process.env.LOVAT_COPY_ENVIRONMENT !== "staging" ||
  process.env.LOVAT_COPY_SOURCE_TEAM !== "8033" ||
  process.env.LOVAT_COPY_EVENT !== "2026casnf" ||
  `${sourceUrl.hostname}:${sourceUrl.port}` ===
    `${targetUrl.hostname}:${targetUrl.port}`
)
  throw new Error("Use the verified production-copy launcher");
sourceUrl.searchParams.set("options", "-c default_transaction_read_only=on");
const source = createDb(sourceUrl.href, {
    maxConnections: 2,
    statementTimeoutMs: 10000,
  }),
  target = createDb(targetUrl.href, {
    maxConnections: 2,
    statementTimeoutMs: 10000,
  });
const fields = ["team1", "team2", "team3", "team4", "team5", "team6"];
const scope = { sourceTeamNumber: 8033, tournamentKey: "2026casnf" };
try {
  const readOnly = await source.$queryRaw`SHOW default_transaction_read_only`;
  if (readOnly[0]?.default_transaction_read_only !== "on")
    throw new Error("Production must be read only");
  const shifts = await source.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    return tx.scouterScheduleShift.findMany({
      where: scope,
      orderBy: { startMatchOrdinalNumber: "asc" },
      include: Object.fromEntries(fields.map((f) => [f, true])),
      take: 201,
    });
  });
  if (!shifts.length || shifts.length > 200)
    throw new Error("Expected a bounded nonempty plan");
  const scouts = [
    ...new Map(
      shifts
        .flatMap((s) => fields.flatMap((f) => s[f]))
        .map((s) => [s.uuid, s]),
    ).values(),
  ];
  if (scouts.some((s) => s.sourceTeamNumber !== 8033))
    throw new Error("Foreign scouter in source plan");
  const collision = await target.scouterScheduleShift.findFirst({
    where: { uuid: { in: shifts.map((s) => s.uuid) }, NOT: scope },
    select: { uuid: true },
  });
  if (collision) throw new Error("Shift ownership collision");
  const foreign = await target.scouter.findFirst({
    where: {
      uuid: { in: scouts.map((s) => s.uuid) },
      sourceTeamNumber: { not: 8033 },
    },
    select: { uuid: true },
  });
  if (foreign) throw new Error("Scouter ownership collision");
  if (process.env.LOVAT_COPY_DRY_RUN !== "true")
    await target.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "number" FROM "RegisteredTeam" WHERE "number"=8033 FOR UPDATE`;
        for (const s of scouts)
          await tx.scouter.upsert({
            where: { uuid: s.uuid },
            update: {},
            create: {
              uuid: s.uuid,
              name: s.name,
              sourceTeamNumber: 8033,
              strikes: s.strikes,
              scouterReliability: s.scouterReliability,
              archived: s.archived,
            },
          });
        await tx.scouterScheduleShift.deleteMany({ where: scope });
        for (const s of shifts)
          await tx.scouterScheduleShift.create({
            data: {
              uuid: s.uuid,
              ...scope,
              startMatchOrdinalNumber: s.startMatchOrdinalNumber,
              endMatchOrdinalNumber: s.endMatchOrdinalNumber,
              ...Object.fromEntries(
                fields.map((f) => [
                  f,
                  { connect: s[f].map((p) => ({ uuid: p.uuid })) },
                ]),
              ),
            },
          });
      },
      { timeout: 60000 },
    );
  const saved = await target.scouterScheduleShift.findMany({
    where: scope,
    orderBy: { startMatchOrdinalNumber: "asc" },
    include: Object.fromEntries(fields.map((f) => [f, true])),
  });
  const digest = (rows) =>
    createHash("sha256")
      .update(
        JSON.stringify(
          rows.map((s) => ({
            id: s.uuid,
            start: s.startMatchOrdinalNumber,
            end: s.endMatchOrdinalNumber,
            stations: fields.map((f) => s[f].map((p) => p.uuid).sort()),
          })),
        ),
      )
      .digest("hex");
  if (
    process.env.LOVAT_COPY_DRY_RUN !== "true" &&
    digest(shifts) !== digest(saved)
  )
    throw new Error("Shift verification failed");
  console.log(
    JSON.stringify({
      environment: "staging",
      sourceReadOnly: true,
      shifts: shifts.length,
      scouters: scouts.length,
      ranges: shifts.map((s) => [
        s.startMatchOrdinalNumber,
        s.endMatchOrdinalNumber,
      ]),
      matchesProduction: digest(shifts) === digest(saved),
      dryRun: process.env.LOVAT_COPY_DRY_RUN === "true",
    }),
  );
} catch {
  console.error("Scoped production shift copy failed");
  process.exitCode = 1;
} finally {
  await source.$disconnect();
  await target.$disconnect();
}
