import { afterAll, beforeAll, expect, test } from "bun:test";
import type { PrismaClient } from "@lovat/db";
import { importMatches } from "../src/jobs/matches";
import type { TbaMatch } from "../src/providers/tba";

const enabled = process.env.LOVAT_DB_TEST === "1";
const parent = 1_800_000 + Math.floor(Math.random() * 100_000);
const temporary = parent + 1;
const numbers = Array.from({ length: 6 }, (_, index) => parent + index);
const eventKey = "2026aliasfixture" + crypto.randomUUID().slice(0, 8);
let db: PrismaClient;

beforeAll(async () => {
  if (!enabled) return;
  const url = new URL(process.env.DATABASE_URL!);
  if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/lovat_test")
    throw new Error("Disposable local fixture DB required");
  const { createDb } = await import("@lovat/db");
  db = createDb(url.href);
  await db.tournament.create({ data: { key: eventKey, name: "Offseason distinct stations", eventType: 99 } });
});
afterAll(async () => {
  if (!db) return;
  try {
    await db.tournament.deleteMany({ where: { key: eventKey } });
    await db.team.deleteMany({ where: { number: { in: numbers } } });
    await db.fetchState.deleteMany({ where: { provider: "tba", resourceKey: { startsWith: "event/" + eventKey + "/" } } });
  } finally { await db.$disconnect(); }
});

test.skipIf(!enabled)("parent and B robot occupy distinct stations together and on opposing alliances", async () => {
  const keys = numbers.map((n) => "frc" + n);
  const suffix = "frc" + parent + "B";
  const makeMatch = (number: number, red: string[], blue: string[]): TbaMatch => ({
    key: eventKey + "_qm" + number, event_key: eventKey,
    comp_level: "qm", set_number: 1, match_number: number,
    time: null, predicted_time: null, actual_time: null, post_result_time: null,
    winning_alliance: "",
    alliances: {
      red: { team_keys: red, score: -1, dq_team_keys: [], surrogate_team_keys: [] },
      blue: { team_keys: blue, score: -1, dq_team_keys: [], surrogate_team_keys: [] },
    }, score_breakdown: null,
  });
  const matches = [
    makeMatch(1, [keys[0]!, suffix, keys[2]!], keys.slice(3)),
    makeMatch(2, [keys[0]!, keys[2]!, keys[3]!], [keys[1]!, keys[4]!, keys[5]!]),
  ];
  await importMatches(eventKey, {
    db, tba: {
      async getMatchEvent() { return { modified: true, data: {key: eventKey, playoff_type: 10, remap_teams: {[keys[1]!]: suffix}}, etag: "event", lastModified: null }; },
      async getMatches() { return { modified: true, data: matches, etag: "matches", lastModified: null }; },
    },
  });
  const builds = await db.eventRobotBuild.findMany({where:{tournamentKey:eventKey}});
  expect(builds).toHaveLength(1);
  for (const match of matches) {
    const slots = await db.teamMatchData.findMany({where:{matchKey:match.key}});
    expect(slots).toHaveLength(6);
    expect(new Set(slots.map(s => s.teamNumber)).size).toBe(6);
    expect(slots.find(s=>s.teamNumber===parent)?.robotBuildId).toBeNull();
    expect(slots.find(s=>s.teamNumber===temporary)?.robotBuildId).toBe(builds[0]!.id);
    expect(slots.find(s=>s.teamNumber===temporary)?.externalParticipantKey).toBe(suffix);
  }
  const slots = await db.teamMatchData.findMany({where:{tournamentKey:eventKey,teamNumber:temporary},orderBy:{matchNumber:"asc"}});
  expect(slots.map(s=>s.alliance)).toEqual(["RED","BLUE"]);
});
