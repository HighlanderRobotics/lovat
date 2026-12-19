import { afterAll, beforeAll, expect, test } from "bun:test";
import type { PrismaClient } from "@lovat/db";
import {
  claimJob,
  enqueueImport,
  reconcileSchedule,
  retryPausedImport,
  runNextJob,
} from "../src/scheduler";
import { day, minute } from "../src/schedule";
import { TbaHttpError, TbaSchemaError } from "../src/providers/tba";

const enabled = process.env.LOVAT_DB_TEST === "1";
const fixture = crypto.randomUUID();
const year = 2094;
const eventKey = `${fixture}-event`;
const kinds = [
  "teams",
  "tournaments",
  "team-seasons",
  "districts",
  "district-teams",
  "tournament-teams",
  "tournament-details",
  "matches",
];
const now = new Date("2094-03-06T18:00:00Z");

let db: PrismaClient;

beforeAll(async () => {
  if (!enabled) return;

  const url = new URL(
    process.env.DATABASE_URL ?? "postgresql://localhost/missing",
  );

  if (
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    url.pathname !== "/lovat_test"
  )
    throw new Error("Use only a disposable local lovat_test database");

  const { createDb } = await import("@lovat/db");
  db = createDb(url.href);

  await db.season.create({ data: { year } });
  await db.tournament.create({
    data: {
      key: eventKey,
      name: "Scheduler fixture",
      seasonYear: year,
      startDate: new Date("2094-03-05T00:00:00Z"),
      endDate: new Date("2094-03-07T00:00:00Z"),
      timezone: "America/Los_Angeles",
    },
  });
});

afterAll(async () => {
  if (!db) return;

  try {
    await db.importJob.deleteMany({
      where: {
        OR: [
          { targetKey: { startsWith: fixture } },
          { targetKey: String(year) },
          { kind: "teams", targetKey: "global" },
        ],
      },
    });
    await db.tournament.delete({ where: { key: eventKey } });
    await db.season.delete({ where: { year } });
  } finally {
    await db.$disconnect();
  }
});

test.skipIf(!enabled)(
  "reconciliation is idempotent, accelerates active jobs and preserves retry delays",
  async () => {
    await reconcileSchedule(db, now, year);
    await reconcileSchedule(db, now, year);

    expect(await db.importJob.count({ where: { targetKey: eventKey } })).toBe(
      3,
    );

    await db.importJob.update({
      where: { kind_targetKey: { kind: "matches", targetKey: eventKey } },
      data: { runAt: new Date(now.getTime() + day) },
    });
    await reconcileSchedule(db, now, year);

    expect(
      (
        await db.importJob.findUniqueOrThrow({
          where: { kind_targetKey: { kind: "matches", targetKey: eventKey } },
        })
      ).runAt.getTime(),
    ).toBe(now.getTime() + minute);

    await db.importJob.update({
      where: { kind_targetKey: { kind: "matches", targetKey: eventKey } },
      data: {
        attempts: 1,
        lastError: "429",
        runAt: new Date(now.getTime() + day),
      },
    });
    await reconcileSchedule(db, now, year);

    expect(
      (
        await db.importJob.findUniqueOrThrow({
          where: { kind_targetKey: { kind: "matches", targetKey: eventKey } },
        })
      ).runAt.getTime(),
    ).toBe(now.getTime() + day);

    // Keep these recurring fixture jobs out of claims in the remaining tests.
    await db.importJob.updateMany({
      where: { kind: { in: kinds } },
      data: { runAt: now },
    });
  },
);

test.skipIf(!enabled)(
  "competing claims lease a due job once, then recover its expired lease",
  async () => {
    const targetKey = `${fixture}-claim`;
    const job = await enqueueImport(db, "matches", targetKey);
    const claims = await Promise.all([claimJob(db), claimJob(db)]);

    expect(claims.filter(Boolean)).toHaveLength(1);
    const claimed = claims.find(Boolean)!;
    expect(claimed.id).toBe(job.id);

    const other = claims.find((candidate) => candidate === null);
    expect(other).toBeNull();

    await db.importJob.update({
      where: { id: job.id },
      data: { leaseExpiresAt: new Date(0) },
    });
    const reclaimed = await claimJob(db);

    expect(reclaimed?.id).toBe(job.id);
    expect(reclaimed?.leaseToken).not.toBe(claimed.leaseToken);

    await db.importJob.delete({ where: { id: job.id } });
  },
);

test.skipIf(!enabled)(
  "successful jobs reschedule, failures honor Retry-After and stale completions are fenced",
  async () => {
    const job = await enqueueImport(db, "matches", eventKey);
    await db.importJob.update({
      where: { id: job.id },
      data: { runAt: new Date(0), attempts: 2, lastError: "old" },
    });

    await runNextJob(db, async () => {});

    const completed = await db.importJob.findUniqueOrThrow({
      where: { id: job.id },
    });
    expect(completed.attempts).toBe(0);
    expect(completed.lastError).toBeNull();
    expect(completed.leaseToken).toBeNull();
    expect(completed.runAt.getTime()).toBeGreaterThan(Date.now());

    await db.importJob.update({
      where: { id: job.id },
      data: { runAt: new Date(0) },
    });
    const before = Date.now();

    await runNextJob(db, async () => {
      throw new TbaHttpError("matches", 429, "300");
    });

    const failed = await db.importJob.findUniqueOrThrow({
      where: { id: job.id },
    });
    expect(failed.attempts).toBe(1);
    expect(failed.lastError).toContain("429");
    expect(failed.runAt.getTime()).toBeGreaterThanOrEqual(before + 300_000);

    await db.importJob.update({
      where: { id: job.id },
      data: { runAt: new Date(0) },
    });

    await runNextJob(db, async (claimed) => {
      await db.importJob.update({
        where: { id: claimed.id },
        data: {
          leaseToken: "replacement-token",
          leaseExpiresAt: new Date(Date.now() + minute),
          lastError: "replacement",
        },
      });
    });

    const replaced = await db.importJob.findUniqueOrThrow({
      where: { id: job.id },
    });
    expect(replaced.leaseToken).toBe("replacement-token");
    expect(replaced.lastError).toBe("replacement");
  },
);

test.skipIf(!enabled)(
  "active matches take priority over an older background job",
  async () => {
    const today = new Date(new Date().toISOString().slice(0, 10));

    await db.tournament.update({
      where: { key: eventKey },
      data: { startDate: today, endDate: today },
    });
    await db.importJob.update({
      where: { kind_targetKey: { kind: "matches", targetKey: eventKey } },
      data: { runAt: new Date(), leaseToken: null, leaseExpiresAt: null },
    });
    const background = await enqueueImport(
      db,
      "team-seasons",
      "2095",
      new Date(0),
    );

    try {
      expect((await claimJob(db))?.targetKey).toBe(eventKey);
    } finally {
      await db.importJob.delete({ where: { id: background.id } });
    }
  },
);

test.skipIf(!enabled)(
  "snapshot claims use a fresh lease and exclude rescheduled jobs",
  async () => {
    const cutoff = new Date(Date.now() - 10 * minute);
    const job = await enqueueImport(
      db,
      "gaps",
      `${fixture}-snapshot`,
      new Date(0),
    );
    try {
      const claimed = await claimJob(db, new Date(), job.id, cutoff);
      expect(claimed?.leaseExpiresAt!.getTime()).toBeGreaterThan(
        Date.now() + minute,
      );
      await db.importJob.update({
        where: { id: job.id },
        data: { leaseToken: null, leaseExpiresAt: null, runAt: new Date() },
      });
      expect(await claimJob(db, new Date(), job.id, cutoff)).toBeNull();
    } finally {
      await db.importJob.delete({ where: { id: job.id } });
    }
  },
);

test.skipIf(!enabled)(
  "one-shot gaps finalize only with the owned lease; failures stay durable",
  async () => {
    const job = await enqueueImport(
      db,
      "gaps",
      `${fixture}-finalize`,
      new Date(0),
    );
    await runNextJob(
      db,
      async () => {
        throw new Error("retry");
      },
      { id: job.id, cutoff: new Date() },
    );
    expect(
      (await db.importJob.findUniqueOrThrow({ where: { id: job.id } }))
        .attempts,
    ).toBe(1);
    await db.importJob.update({
      where: { id: job.id },
      data: { runAt: new Date(0) },
    });
    await runNextJob(db, async () => {}, { id: job.id, cutoff: new Date() });
    expect(await db.importJob.findUnique({ where: { id: job.id } })).toBeNull();
  },
);

test.skipIf(!enabled)(
  "pauses previously looping event-detail validation without leasing it again, then permits targeted recovery",
  async () => {
    const target = `${fixture}-schema-pause`;
    const job = await enqueueImport(
      db,
      "tournament-details",
      target,
      new Date(0),
    );
    await db.importJob.update({
      where: { id: job.id },
      data: { attempts: 1075, lastError: "ZodError" },
    });

    await runNextJob(
      db,
      async () => {
        throw new TbaSchemaError(`event/${target}/awards`, []);
      },
      { id: job.id, cutoff: new Date() },
    );

    const paused = await db.importJob.findUniqueOrThrow({
      where: { id: job.id },
    });
    expect(paused.attempts).toBe(1076);
    expect(paused.lastError).toContain(`event/${target}/awards`);
    expect(paused.leaseToken).toBeNull();
    expect(await claimJob(db, new Date(), job.id)).toBeNull();
    await enqueueImport(db, "tournament-details", target, new Date(0));
    expect(await claimJob(db, new Date(), job.id)).toBeNull();

    expect(await retryPausedImport(db, target)).toBe(true);
    expect(await retryPausedImport(db, target)).toBe(false);
    const resumed = await claimJob(db, new Date(), job.id);
    expect(resumed?.id).toBe(job.id);
    expect(resumed?.attempts).toBe(0);
    expect(resumed?.lastError).toBeNull();
  },
);

test.skipIf(!enabled)(
  "new event-detail schema failures get a retry but match jobs keep their normal backoff",
  async () => {
    const target = `${fixture}-schema-retry`;
    const validation = new TbaSchemaError("event/example", []);
    for (const kind of ["tournament-details", "matches"] as const) {
      const job = await enqueueImport(db, kind, target);
      for (let i = 1; i <= 3; i++) {
        await db.importJob.update({
          where: { id: job.id },
          data: { runAt: new Date(0) },
        });
        await runNextJob(
          db,
          async () => {
            throw validation;
          },
          { id: job.id, cutoff: new Date() },
        );
        const stored = await db.importJob.findUniqueOrThrow({
          where: { id: job.id },
        });
        expect(stored.attempts).toBe(i);
        expect(stored.runAt.getUTCFullYear()).toBe(
          kind === "tournament-details" && i === 3
            ? 9999
            : new Date().getUTCFullYear(),
        );
      }
    }
  },
);
