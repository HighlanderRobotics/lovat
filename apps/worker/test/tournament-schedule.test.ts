import { expect, test } from "bun:test";
import type { PrismaClient } from "@lovat/db";
import {
  enqueueImport,
  executeImport,
  reconcileSchedule,
  runNextJob,
} from "../src/scheduler";

for (const timestamp of ["2026-12-31T23:59:59Z", "2027-01-01T00:00:00Z"]) {
  test(`does not automatically queue non-2026 tournament catalogs at ${timestamp}`, async () => {
    const now = new Date(timestamp);
    const queued: { kind: string; targetKey: string; runAt: Date }[] = [];
    const db = {
      districtSeason: { findMany: async () => [] },
      tournament: { findMany: async () => [] },
      importJob: {
        findMany: async () => [],
        upsert: async ({ create }: { create: (typeof queued)[number] }) => {
          queued.push(create);
          return create;
        },
      },
    } as unknown as PrismaClient;

    await reconcileSchedule(db, now);

    expect(queued.filter((job) => job.kind === "tournaments")).toEqual(
      now.getUTCFullYear() === 2026
        ? [{ kind: "tournaments", targetKey: "2026", runAt: now }]
        : [],
    );
  });
}

test("archived events are only discovered during explicit backfill", async () => {
  const queued: string[] = [];
  const db = {
    districtSeason: { findMany: async () => [] },
    tournament: {
      findMany: async () => [
        {
          key: "2025test",
          startDate: new Date("2025-03-01Z"),
          endDate: new Date("2025-03-02Z"),
          timezone: "UTC",
        },
      ],
    },
    importJob: {
      findMany: async () => [],
      upsert: async ({ create }: { create: { kind: string } }) => {
        queued.push(create.kind);
        return create;
      },
    },
  } as unknown as PrismaClient;
  await reconcileSchedule(db, new Date("2026-11-19Z"), 2025);
  expect(queued).toEqual([]);
  await reconcileSchedule(db, new Date("2026-11-19Z"), 2025, true);
  expect(queued.sort()).toEqual([
    "matches",
    "tournament-details",
    "tournament-teams",
  ]);
});

test("rejects manually queued non-2026 catalogs without writing a job", async () => {
  const db = {} as PrismaClient;
  for (const year of ["2025", "2027"]) {
    await expect(enqueueImport(db, "tournaments", year)).rejects.toThrow(
      "limited to 2026",
    );
  }
});

test("retires an old non-2026 catalog job without fetching or rescheduling", async () => {
  let deleted = false;
  const db = {
    $queryRaw: async () => [
      {
        id: "old-job",
        kind: "tournaments",
        targetKey: "2027",
        runAt: new Date(),
        leaseToken: "lease",
        attempts: 0,
      },
    ],
    importJob: {
      deleteMany: async () => {
        deleted = true;
        return { count: 1 };
      },
    },
  } as unknown as PrismaClient;
  await expect(
    executeImport({ kind: "tournaments", targetKey: "2025" }, db),
  ).resolves.toBeUndefined();
  expect(await runNextJob(db)).toBe(true);
  expect(deleted).toBe(true);
});
