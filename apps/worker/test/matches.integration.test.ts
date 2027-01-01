import { afterAll, beforeAll, expect, test } from "bun:test";
import type { PrismaClient } from "@lovat/db";
import { importMatches } from "../src/jobs/matches";
import type { TbaMatch } from "../src/providers/tba";

const enabled = process.env.LOVAT_DB_TEST === "1";
const eventKey = `match-fixture-${crypto.randomUUID()}`;
const teamNumber = 3_000_000 + Math.floor(Math.random() * 1_000_000);

let db: PrismaClient;
let reportId: string;

const match = (suffix = "qm1"): TbaMatch => ({
  key: `${eventKey}_${suffix}`,
  event_key: eventKey,
  comp_level: "qm",
  set_number: 1,
  match_number: 1,
  time: 1_770_000_000,
  predicted_time: null,
  actual_time: null,
  post_result_time: null,
  winning_alliance: "",
  alliances: {
    red: {
      team_keys: [`frc${teamNumber}B`],
      score: -1,
      dq_team_keys: [],
      surrogate_team_keys: [`frc${teamNumber}B`],
    },
    blue: {
      team_keys: [`frc${teamNumber + 1}`],
      score: -1,
      dq_team_keys: [],
      surrogate_team_keys: [],
    },
  },
  score_breakdown: null,
});

function provider(
  data: TbaMatch[],
  eventEtag = "event-v1",
  matchEtag = "matches-v1",
) {
  return {
    async getMatchEvent() {
      return {
        modified: true as const,
        data: {
          key: eventKey,
          playoff_type: 10,
          remap_teams: { [`frc${teamNumber}`]: `frc${teamNumber}B` },
        },
        etag: eventEtag,
        lastModified: null,
      };
    },

    async getMatches() {
      return {
        modified: true as const,
        data,
        etag: matchEtag,
        lastModified: null,
      };
    },
  };
}

beforeAll(async () => {
  if (!enabled) return;

  const url = new URL(
    process.env.DATABASE_URL ?? "postgresql://localhost/missing",
  );

  if (
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    url.pathname !== "/lovat_test"
  ) {
    throw new Error("Use only a disposable local lovat_test database");
  }

  const { createDb } = await import("@lovat/db");
  db = createDb(url.href);

  await db.tournament.create({
    data: { key: eventKey, name: "Match fixture" },
  });
  await db.team.create({ data: { number: teamNumber, name: "Original name" } });
  await db.teamMatchData.create({
    data: {
      key: `${eventKey}_qm1_0`,
      tournamentKey: eventKey,
      teamNumber,
      matchType: "QUALIFICATION",
      matchNumber: 1,
    },
  });

  const scouter = await db.scouter.create({
    data: {
      sourceTeam: {
        create: {
          number: teamNumber,
          code: crypto.randomUUID(),
          email: "fixture@example.invalid",
        },
      },
    },
  });

  const report = await db.scoutReport.create({
    data: {
      teamMatchKey: `${eventKey}_qm1_0`,
      scouterUuid: scouter.uuid,
      startTime: new Date(),
      notes: "Fixture report",
      robotRoles: [],
      driverAbility: 0,
      beached: "NEITHER",
      defenseEffectiveness: 0,
      feederTypes: [],
      intakeType: "NEITHER",
      fieldTraversal: "NONE",
      scoresWhileMoving: false,
      disrupts: false,
      endgameClimb: "NOT_ATTEMPTED",
      autoClimb: "NOT_ATTEMPTED",
    },
  });

  reportId = report.uuid;
});

afterAll(async () => {
  if (!db) return;

  try {
    await db.apiOutbox.deleteMany({
      where: { dedupeKey: { startsWith: "analysis:" + teamNumber + ":" } },
    });
    await db.analysisRevision.deleteMany({ where: { teamNumber } });
    await db.tournament.delete({ where: { key: eventKey } });
    await db.team.deleteMany({
      where: { number: { in: [teamNumber, teamNumber + 1] } },
    });
    await db.fetchState.deleteMany({
      where: {
        provider: "tba",
        resourceKey: {
          in: [
            `event/${eventKey}/matches?dependency=event`,
            `event/${eventKey}/matches`,
          ],
        },
      },
    });
  } finally {
    await db.$disconnect();
  }
});

test.skipIf(!enabled)(
  "imports remapped participants, preserves scouting links and updates results idempotently",
  async () => {
    const qualification = match();
    const final = { ...match("f1m1"), comp_level: "f" as const };
    const practice = { ...match("pm1"), comp_level: "pm" as const };

    await importMatches(eventKey, {
      db,
      tba: provider([final, practice, qualification]),
    });

    const slot = await db.teamMatchData.findUniqueOrThrow({
      where: { key: `${eventKey}_qm1_0` },
      include: { scoutReports: true },
    });
    expect(slot.matchKey).toBe(qualification.key);
    expect(slot.externalParticipantKey).toBe(`frc${teamNumber}B`);
    expect(slot.surrogate).toBe(true);
    expect(slot.robotBuildId).not.toBeNull();
    const build = await db.eventRobotBuild.findUniqueOrThrow({ where: { id: slot.robotBuildId! } });
    expect(build).toMatchObject({ tournamentKey: eventKey, teamNumber, parentTeamNumber: teamNumber, variant: "B", displayName: teamNumber + "B" });
    expect(await db.eventRobotBuild.count({ where: { tournamentKey: eventKey } })).toBe(1);
    expect(slot.scoutReports[0]?.uuid).toBe(reportId);
    expect(
      (await db.team.findUniqueOrThrow({ where: { number: teamNumber } })).name,
    ).toBe("Original name");
    expect(
      (
        await db.teamMatchData.findUniqueOrThrow({
          where: { key: `${eventKey}_em14_0` },
        })
      ).matchKey,
    ).toBe(final.key);
    expect(
      await db.match.findUnique({ where: { key: practice.key } }),
    ).toBeNull();

    qualification.alliances.red.score = 100;
    qualification.alliances.blue.score = 90;
    qualification.winning_alliance = "red";
    qualification.score_breakdown = {
      red: { totalPoints: 100, nested: { auto: 20 } },
      blue: { totalPoints: 90 },
    };

    await importMatches(eventKey, {
      db,
      tba: provider([qualification, final], "event-v1", "matches-v2"),
    });

    const saved = await db.match.findUniqueOrThrow({
      where: { key: qualification.key },
      include: { alliances: true },
    });
    expect(saved.status).toBe("COMPLETED");
    expect(saved.winningAlliance).toBe("RED");
    expect(saved.scheduledTime?.toISOString()).toBe(
      new Date(qualification.time! * 1000).toISOString(),
    );
    expect(
      saved.alliances.find((alliance) => alliance.color === "RED")
        ?.scoreBreakdown,
    ).toEqual(qualification.score_breakdown.red);
    expect(await db.match.count({ where: { tournamentKey: eventKey } })).toBe(
      2,
    );
    expect(
      await db.teamMatchData.count({ where: { tournamentKey: eventKey } }),
    ).toBe(4);
  },
);

test.skipIf(!enabled)(
  "reuses match validators only when event metadata is unchanged",
  async () => {
    const before = await db.tournament.findUniqueOrThrow({
      where: { key: eventKey },
    });
    const tba = {
      ...provider([]),
      async getMatches(_key: string, options?: { etag?: string | null }) {
        expect(options?.etag).toBe("matches-v2");
        return {
          modified: false as const,
          etag: "matches-v2",
          lastModified: null,
        };
      },
    };

    await importMatches(eventKey, { db, tba });
    expect(
      (await db.tournament.findUniqueOrThrow({ where: { key: eventKey } }))
        .officialDataRevision,
    ).toBe(before.officialDataRevision);

    await importMatches(eventKey, {
      db,
      tba: {
        ...provider([match()], "event-v2"),
        async getMatches(_key, options) {
          expect(options?.etag).toBeUndefined();
          return provider([match()], "event-v2", "matches-v3").getMatches();
        },
      },
    });
  },
);

test.skipIf(!enabled)(
  "participant changes with reports roll back results and cache headers",
  async () => {
    const before = await db.tournament.findUniqueOrThrow({
      where: { key: eventKey },
    });
    const changed = match();
    changed.alliances.red.team_keys = [`frc${teamNumber + 1}`];

    await expect(
      importMatches(eventKey, {
        db,
        tba: provider([changed], "event-v3", "bad"),
      }),
    ).rejects.toThrow("reconciliation");

    expect(
      (
        await db.teamMatchData.findUniqueOrThrow({
          where: { key: `${eventKey}_qm1_0` },
        })
      ).teamNumber,
    ).toBe(teamNumber);
    expect(
      await db.scoutReport.findUnique({ where: { uuid: reportId } }),
    ).not.toBeNull();
    expect(
      (
        await db.fetchState.findUniqueOrThrow({
          where: {
            provider_resourceKey: {
              provider: "tba",
              resourceKey: `event/${eventKey}/matches`,
            },
          },
        })
      ).etag,
    ).toBe("matches-v3");
    expect(
      (await db.tournament.findUniqueOrThrow({ where: { key: eventKey } }))
        .officialDataRevision,
    ).toBe(before.officialDataRevision);

    changed.alliances.red.team_keys = [];
    await expect(
      importMatches(eventKey, {
        db,
        tba: provider([changed], "event-v3", "bad"),
      }),
    ).rejects.toThrow("reconciliation");
  },
);

test("rejects empty tournament keys before loading clients", async () => {
  await expect(importMatches(" ")).rejects.toThrow("required");
});

test.skipIf(!enabled)(
  "flags impossible ball totals on fresh and cached score imports without changing verified reports",
  async () => {
    const { uuid: _uuid, ...reportData } =
      await db.scoutReport.findUniqueOrThrow({ where: { uuid: reportId } });
    const cases = [
      ["UNVERIFIED", 99, "UNVERIFIED"],
      ["UNVERIFIED", 100, "UNVERIFIED"],
      ["UNVERIFIED", 101, "FLAGGED_SYSTEM"],
      ["VERIFIED", 1000, "VERIFIED"],
      ["FLAGGED_USER", 1000, "FLAGGED_USER"],
      ["BAD_REPORT", 1000, "BAD_REPORT"],
      ["UNVERIFIED", 1000, "UNVERIFIED", true],
    ] as const;
    const reports = [];
    for (const [reliability, balls, expected, training = false] of cases) {
      const report = await db.scoutReport.create({
        data: {
          ...reportData,
          reliability,
          training,
          events: {
            create: [
              {
                time: 10,
                action: "STOP_SCORING",
                position: "HUB",
                points: 50,
                quantity: 50,
              },
              {
                time: 20,
                action: "STOP_SCORING",
                position: "HUB",
                points: balls - 50,
                quantity: balls - 50,
              },
              {
                time: 30,
                action: "STOP_FEEDING",
                position: "HUB",
                points: 0,
                quantity: 1000,
              },
            ],
          },
        },
      });
      reports.push({ uuid: report.uuid, expected });
    }
    await importMatches(eventKey, { db, tba: provider([match()]) });
    expect(
      (
        await db.scoutReport.findUniqueOrThrow({
          where: { uuid: reports[2]!.uuid },
        })
      ).reliability,
    ).toBe("UNVERIFIED");

    const completed = match();
    completed.alliances.red.score = 100;
    completed.alliances.blue.score = 20;
    const blueReport = await db.scoutReport.create({
      data: {
        ...reportData,
        teamMatchKey: `${eventKey}_qm1_3`,
        events: {
          create: {
            time: 20,
            action: "STOP_SCORING",
            position: "HUB",
            points: 21,
            quantity: 21,
          },
        },
      },
    });
    const cacheKey = `flag-cache-${crypto.randomUUID()}`;
    await db.cachedAnalysis.create({ data: { key: cacheKey } });
    await importMatches(eventKey, { db, tba: provider([completed]) });
    expect(
      (
        await db.scoutReport.findUniqueOrThrow({
          where: { uuid: blueReport.uuid },
        })
      ).reliability,
    ).toBe("FLAGGED_SYSTEM");
    for (const { uuid, expected } of reports) {
      expect(
        (await db.scoutReport.findUniqueOrThrow({ where: { uuid } }))
          .reliability,
      ).toBe(expected);
    }
    expect(
      await db.cachedAnalysis.findUnique({ where: { key: cacheKey } }),
    ).toBeNull();

    const priorRevision = await db.analysisRevision.findUniqueOrThrow({
      where: { teamNumber },
    });
    const lateReport = await db.scoutReport.create({
      data: {
        ...reportData,
        events: {
          create: {
            time: 20,
            action: "STOP_SCORING",
            position: "HUB",
            points: 101,
            quantity: null,
          },
        },
      },
    });
    await importMatches(eventKey, {
      db,
      tba: {
        ...provider([]),
        getMatches: async () => ({
          modified: false as const,
          etag: "matches-v1",
          lastModified: null,
        }),
      },
    });
    expect(
      (
        await db.scoutReport.findUniqueOrThrow({
          where: { uuid: lateReport.uuid },
        })
      ).reliability,
    ).toBe("FLAGGED_SYSTEM");
    const revision = await db.analysisRevision.findUniqueOrThrow({
      where: { teamNumber },
    });
    expect(revision.revision).toBeGreaterThan(priorRevision.revision);
    const effect = await db.apiOutbox.findUniqueOrThrow({
      where: { dedupeKey: "analysis:" + teamNumber + ":" + revision.revision },
    });
    expect(effect.payload).toEqual({
      kind: "cache.revision",
      teamNumber,
      revision: String(revision.revision),
    });
  },
);

test.skipIf(!enabled)(
  "imports historical bracket display order and gaps in play sequence",
  async () => {
    const games = [
      [1, 1, 0],
      [1, 2, 3_600],
      [2, 1, 480],
      [2, 2, 4_080],
    ].map(([set, number, offset]) => ({
      ...match(`qf${set}m${number}`),
      comp_level: "qf" as const,
      set_number: set!,
      match_number: number!,
      time: 1_770_000_000 + offset!,
    }));
    const tba = provider(games, "historical-event", "historical-matches");
    const event = await tba.getMatchEvent();

    await importMatches(eventKey, {
      db,
      tba: {
        ...tba,
        getMatchEvent: async () => ({
          ...event,
          data: { ...event.data, playoff_type: 0 },
        }),
      },
    });

    const imported = await db.match.findMany({
      where: { key: { in: games.map((game) => game.key) } },
      orderBy: { displayOrder: "asc" },
    });

    expect(imported.map((game) => game.key)).toEqual([
      `${eventKey}_qf1m1`,
      `${eventKey}_qf2m1`,
      `${eventKey}_qf1m2`,
      `${eventKey}_qf2m2`,
    ]);
    expect(
      await db.tournamentGap.findFirst({
        where: {
          afterMatchKey: `${eventKey}_qf2m1`,
          beforeMatchKey: `${eventKey}_qf1m2`,
        },
      }),
    ).not.toBeNull();
  },
);
