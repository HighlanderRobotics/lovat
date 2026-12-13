import { expect, it, vi } from "vitest";
import {
  reportEvidence,
  reviewReasons,
  screeningPolicy,
  systemReasons,
  reportBonus,
} from "@lovat/db";
import { invoke, testUser } from "./helpers/handlerHarness.js";
import { classifyReportReliability } from "../src/handler/manager/scoutreports/reportReliability.js";
import { getReportScreening } from "../src/handler/manager/scoutreports/getReportScreening.js";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("../src/prismaClient.js", () => ({
  default: { scoutReport: { findMany } },
}));

const policy = screeningPolicy("2026cagle");
const row = (source: number, activity: number, points = 0) => ({
  source,
  activity,
  points,
  scored: points,
  earliest: 0,
  latest: 150,
});
const absent = row(1, 0);

it("does not transfer season-specific scoring or clocks to the next game", () => {
  const unknown = screeningPolicy("2027fixture");
  expect(
    systemReasons(unknown, { ...row(1, 1, 900), latest: 500 }, 10),
  ).toEqual([]);
  expect(reportBonus("2027fixture", "SUCCEEDED", "L3")).toBe(0);
  expect(reviewReasons(unknown, absent, [row(2, 4), row(3, 4)])).toEqual([
    "SILENT_WITH_ACTIVE_PEERS",
  ]);
});

it("skips practice and does not penalize a lone silent report", () => {
  expect(
    classifyReportReliability({
      tournamentKey: "2026test",
      matchType: "PRACTICE",
      autoClimb: "SUCCEEDED",
      endgameClimb: "L3",
      events: [{ time: 900, points: 1000, action: "STOP_SCORING" }],
    }),
  ).toBe("UNVERIFIED");
  expect(systemReasons(policy, reportEvidence([]))).toEqual([]);
  expect(reviewReasons(policy, absent, [])).toEqual([]);
});

it.each([-1, NaN, Infinity])(
  "rejects invalid elapsed time %s in any game",
  (time) => {
    expect(
      systemReasons(
        {},
        reportEvidence([{ time, points: 0, action: "START_MATCH" }]),
      ),
    ).toEqual(["INVALID_CLOCK"]);
  },
);

it("uses strict thresholds, preserves fractional seconds, and separates review from exclusion", () => {
  const clock = { seconds: 100 };
  expect(reviewReasons(clock, { ...absent, latest: 110 }, [])).toEqual([]);
  expect(reviewReasons(clock, { ...absent, latest: 125 }, [])).toEqual([
    "CHECK_CLOCK",
  ]);
  expect(systemReasons(clock, { ...absent, latest: 125 })).toEqual([]);
  expect(systemReasons(clock, { ...absent, latest: 125.01 })).toEqual([
    "CLOCK_OVERRUN",
  ]);
});

it("compares completed alliance scores only to the scoring quantity with a points fallback", () => {
  const evidence = reportEvidence(
    [
      { time: 2, action: "STOP_SCORING", points: 9, quantity: 3 },
      { time: 4, action: "STOP_SCORING", points: 4, quantity: null },
      { time: 5, action: "STOP_FEEDING", points: 0, quantity: 999 },
    ],
    45,
  );
  expect(evidence).toMatchObject({ points: 58, scored: 7 });
  for (const score of [null, undefined, -1, 7]) {
    expect(systemReasons(policy, evidence, score)).toEqual([]);
  }
  expect(systemReasons(policy, evidence, 6)).toEqual(["ABOVE_ALLIANCE_SCORE"]);
});

it("requires independent agreement, ignores self and collapses duplicate sources", () => {
  expect(
    reviewReasons(policy, absent, [row(1, 10), row(2, 10), row(2, 10)]),
  ).toEqual([]);
  expect(reviewReasons(policy, absent, [row(2, 4), row(3, 12)])).toEqual([]);
  expect(
    reviewReasons(policy, absent, [row(2, 1), row(2, 19), row(3, 10)]),
  ).toEqual(["SILENT_WITH_ACTIVE_PEERS"]);
  const peers = [row(2, 9, 9), row(3, 9, 9)];
  expect(reviewReasons(policy, row(1, 3, 27), peers)).toEqual([]);
  expect(reviewReasons(policy, row(1, 2, 28), peers)).toEqual([
    "ACTIVITY_DISAGREEMENT",
    "POINT_DISAGREEMENT",
  ]);
});

const params = { tournamentKey: "2026cagle" };
it("denies analysts and missing keys before accessing reports", async () => {
  findMany.mockClear();
  expect(
    (
      await invoke(getReportScreening, {
        params,
        user: { ...testUser, role: "ANALYST" },
      })
    ).statusCode,
  ).toBe(403);
  expect((await invoke(getReportScreening)).statusCode).toBe(400);
  expect(findMany).not.toHaveBeenCalled();
});

const fixture = (
  sourceTeamNumber: number,
  uuid: string,
  reliability = "UNVERIFIED",
) => ({
  uuid,
  scouter: { sourceTeamNumber },
  teamMatchKey: "slot",
  reliability,
  autoClimb: "FAILED",
  endgameClimb: "FAILED",
  teamMatchData: {
    teamNumber: 254,
    matchNumber: 1,
    matchType: "QUALIFICATION",
    alliance: "RED",
    match: {
      status: "COMPLETED",
      alliances: [
        { color: "BLUE", score: 1 },
        { color: "RED", score: 10 },
      ],
    },
  },
  events: [{ time: 12, action: "STOP_SCORING", points: 5 }],
});

it("honors both visibility filters and only returns own candidates without peer identities", async () => {
  const user = {
    ...testUser,
    teamSourceRule: { mode: "INCLUDE", items: [8033, 2, 3] },
    tournamentSourceRule: { mode: "EXCLUDE", items: ["other"] },
  };
  findMany.mockResolvedValueOnce([
    { ...fixture(8033, "mine"), events: [] },
    fixture(2, "other1"),
    fixture(3, "other2", "VERIFIED"),
    fixture(8033, "accepted", "VERIFIED"),
    fixture(8033, "persisted", "FLAGGED_SYSTEM"),
  ]);
  const response = await invoke(getReportScreening, { params, user });
  expect(findMany.mock.calls[0][0].where.AND).toEqual([
    {
      training: false,
      scouter: { sourceTeamNumber: { in: [8033, 2, 3] } },
      teamMatchData: { tournamentKey: { notIn: ["other"] } },
    },
    {
      teamMatchData: { ...params, matchType: { not: "PRACTICE" } },
      reliability: { in: ["UNVERIFIED", "VERIFIED", "FLAGGED_SYSTEM"] },
    },
  ]);
  const slot = { teamNumber: 254, matchType: "QUALIFICATION", matchNumber: 1 };
  expect(response.body).toEqual({
    items: [
      {
        ...slot,
        uuid: "mine",
        reliability: "UNVERIFIED",
        recommendation: "REVIEW",
        reasons: ["SILENT_WITH_ACTIVE_PEERS", "POINT_DISAGREEMENT"],
      },
      {
        ...slot,
        uuid: "persisted",
        reliability: "FLAGGED_SYSTEM",
        recommendation: "SYSTEM",
        reasons: ["EXISTING_SYSTEM_FLAG"],
      },
    ],
  });
});

it("does not borrow witnesses from another robot or a flagged source", async () => {
  findMany.mockResolvedValueOnce([
    { ...fixture(8033, "mine"), events: [] },
    fixture(2, "other1"),
    fixture(3, "other2", "FLAGGED_SYSTEM"),
    { ...fixture(4, "other3"), teamMatchKey: "different" },
    fixture(8033, "own-alliance-valid"),
  ]);
  expect((await invoke(getReportScreening, { params })).body).toEqual({
    items: [],
  });
});
