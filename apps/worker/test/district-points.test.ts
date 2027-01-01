import { expect, test } from "bun:test";
import { createTbaClient } from "../src/providers/tba";
import {
  importDistrictPoints,
  importEventDistrictPoints,
} from "../src/jobs/district-points";
import type { PrismaClient } from "@lovat/db";
import { reconcileSchedule } from "../src/scheduler";

const components = {
  qual_points: 9,
  alliance_points: 12,
  elim_points: 20,
  award_points: 5,
  total: 46,
};
const sample = [
  {
    team_key: "frc8033",
    rank: 5,
    rookie_bonus: 0,
    other_bonus: 2,
    adjustments: -1,
    point_total: 47,
    event_points: [
      { ...components, event_key: "2026casnf", district_cmp: false },
    ],
  },
];
const result = <T>(data: T) => ({
  modified: true as const,
  data,
  etag: "verified",
  lastModified: null,
});

test("TBA client reads documented endpoints, preserves null and component points, rejects duplicate teams", async () => {
  const paths: string[] = [];
  const client = createTbaClient({
    apiKey: "fixture",
    fetcher: (async (url: URL) => {
      paths.push(url.pathname);
      return Response.json(
        url.pathname.endsWith("rankings")
          ? sample
          : url.pathname.endsWith("advancement")
            ? null
            : { points: { frc8033: components } },
      );
    }) as unknown as typeof fetch,
  });
  expect(await client.getDistrictRankings("2026ca")).toMatchObject({
    modified: true,
    data: sample,
  });
  expect(await client.getDistrictAdvancement("2026ca")).toMatchObject({
    modified: true,
    data: null,
  });
  expect(await client.getEventDistrictPoints("2026casnf")).toMatchObject({
    modified: true,
    data: { points: { frc8033: components } },
  });
  expect(paths).toEqual([
    "/api/v3/district/2026ca/rankings",
    "/api/v3/district/2026ca/advancement",
    "/api/v3/event/2026casnf/district_points",
  ]);
  const bad = createTbaClient({
    apiKey: "fixture",
    fetcher: (async () =>
      Response.json([...sample, ...sample])) as unknown as typeof fetch,
  });
  await expect(bad.getDistrictRankings("2026ca")).rejects.toThrow(
    "TBA schema mismatch",
  );
});

test("imports standings and event points independently with cache metadata, skips unmapped events and 304", async () => {
  const writes: Record<string, unknown>[] = [];
  let district: string | null = "2026ca";
  const tx = {
    districtSeason: {
      update: async (args: Record<string, unknown>) => {
        writes.push(args);
      },
    },
    tournament: {
      update: async (args: Record<string, unknown>) => {
        writes.push(args);
      },
    },
    fetchState: {
      upsert: async (args: Record<string, unknown>) => {
        writes.push(args);
      },
    },
  };
  const db = {
    districtSeason: { findUniqueOrThrow: async () => ({ seasonYear: 2026 }) },
    tournament: {
      findUniqueOrThrow: async () => ({ districtSeasonKey: district }),
    },
    fetchState: {
      findUnique: async () => ({ etag: "cached", lastModified: null }),
    },
    $transaction: async (fn: (transaction: typeof tx) => Promise<void>) =>
      fn(tx),
  } as unknown as PrismaClient;
  await importDistrictPoints("2026ca", {
    db,
    tba: {
      getDistrictRankings: async (_, options) => {
        expect(options?.etag).toBe("cached");
        return result(sample);
      },
      getDistrictAdvancement: async () =>
        result({
          teams: { frc8033: { dcmp: true, cmp: false } },
          cutoffs: null,
        }),
    },
  });
  expect(writes[0]).toHaveProperty("data.pointsRankings", sample);
  expect(writes[2]).toHaveProperty("data.advancement.teams.frc8033.dcmp", true);
  await importEventDistrictPoints("2026casnf", {
    db,
    tba: {
      getEventDistrictPoints: async () =>
        result({ points: { frc8033: components } }),
    },
  });
  expect(writes[4]).toHaveProperty(
    "data.districtPoints.points.frc8033.total",
    46,
  );
  const before = writes.length;
  await importDistrictPoints("2026ca", {
    db,
    tba: {
      getDistrictRankings: async () => ({
        modified: false,
        etag: "cached",
        lastModified: null,
      }),
      getDistrictAdvancement: async () => ({
        modified: false,
        etag: "cached",
        lastModified: null,
      }),
    },
  });
  district = null;
  await importEventDistrictPoints("2026regional", {
    db,
    tba: {
      getEventDistrictPoints: async () => {
        throw new Error("must not call");
      },
    },
  });
  expect(writes).toHaveLength(before);
});

test("scheduler queues district and event points only for district events", async () => {
  const queued: { kind: string; targetKey: string }[] = [];
  const now = new Date("2026-03-03T01:00:00Z");
  const when = {
    startDate: new Date("2026-03-05Z"),
    endDate: new Date("2026-03-07Z"),
    timezone: "UTC",
  };
  const db = {
    districtSeason: { findMany: async () => [{ key: "2026ca" }] },
    tournament: {
      findMany: async () => [
        { key: "2026casnf", districtSeasonKey: "2026ca", ...when },
        { key: "2026regional", districtSeasonKey: null, ...when },
      ],
    },
    importJob: {
      findMany: async () => [],
      upsert: async ({ create }: { create: (typeof queued)[number] }) => {
        queued.push(create);
      },
    },
  } as unknown as PrismaClient;
  await reconcileSchedule(db, now);
  expect(
    queued
      .filter((row) => row.kind.includes("points"))
      .map(({ kind, targetKey }) => ({ kind, targetKey })),
  ).toEqual([
    { kind: "district-points", targetKey: "2026ca" },
    { kind: "event-district-points", targetKey: "2026casnf" },
  ]);
});
