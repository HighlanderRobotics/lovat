import { createDb } from "@lovat/db";
import { formResponseSchema } from "@lovat/api/dashboard";
import { configuredFormPhotoBucket } from "../src/services/formPhotos.js";
import {
  migrateResponsePhotos,
  writeResponse,
} from "../src/services/formResponses.js";

const team = Number(
  process.argv.find((arg) => arg.startsWith("--team="))?.slice(7),
);
if (!Number.isSafeInteger(team) || team <= 0 || !process.env.DATABASE_URL)
  throw new Error(
    "Explicit --team=<number> and verified DATABASE_URL required",
  );
const apply = process.argv.includes("--apply");
const bucket = configuredFormPhotoBucket(process.env);
if (apply && !bucket)
  throw new Error("Configure the private photo bucket first");
const db = createDb(process.env.DATABASE_URL);
let moved = 0,
  scanned = 0;
try {
  const rows = await db.dashboardResource.findMany({
    where: { teamNumber: team, kind: { startsWith: "form-response:" } },
  });
  for (const row of rows) {
    const r = formResponseSchema.parse(row.payload);
    if (
      !r.questions.some(
        (q) =>
          q.kind === "Photo" &&
          Array.isArray(r.answers[q.id]) &&
          (r.answers[q.id] as string[]).some((p) =>
            p.startsWith("data:image/"),
          ),
      )
    )
      continue;
    scanned++;
    if (!apply) continue;
    const next = await migrateResponsePhotos(bucket, team, r);
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(${team})::text`;
      const current = await tx.dashboardResource.findUnique({
        where: {
          teamNumber_kind_id: { teamNumber: team, kind: row.kind, id: row.id },
        },
      });
      // Never replace a newer response or undo a void while migration is running.
      if (
        !current ||
        current.updatedAt.getTime() !== row.updatedAt.getTime() ||
        JSON.stringify(current.payload) !== JSON.stringify(row.payload)
      )
        throw new Error("Response changed; retry migration");
      await writeResponse(tx, team, next);
    });
    moved++;
  }
  console.log(JSON.stringify({ team, scanned, moved, dryRun: !apply }));
} finally {
  await db.$disconnect();
}
