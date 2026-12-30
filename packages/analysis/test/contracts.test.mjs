import test from "node:test";
import assert from "node:assert/strict";
import { eventTupleSchema, gameData2026Schema } from "@lovat/api";
import { EventTuple, GameData } from "@lovat/contracts/games/2026";
import { eventActions, eventPositions } from "@lovat/games/2026";
import { Value } from "@sinclair/typebox/value";
test("TypeBox and legacy codecs agree on event indices and quantities", () => {
  for (let a = -1; a <= eventActions.length; a++)
    for (let p = -1; p <= eventPositions.length; p++)
      for (const suffix of [[], [0], [1], [-1], [0.5], [0, 0]]) {
        const event = [1.5, a, p, ...suffix];
        assert.equal(
          Value.Check(EventTuple, event),
          eventTupleSchema.safeParse(event).success,
          JSON.stringify(event),
        );
      }
});
test("2026 data accepts valid reports and rejects malformed post-match fields", () => {
  const sample = {
    notes: "",
    events: [[0, 2, 8]],
    robotRoles: ["CYCLING"],
    mobility: "NONE",
    beached: "NEITHER",
    feederTypes: [],
    intakeType: "GROUND",
    driverAbility: 3,
    disrupts: false,
    defenseEffectiveness: 1,
    scoresWhileMoving: false,
    autoClimb: "FAILED",
    endgameClimb: "L1",
  };
  for (const patch of [
    {},
    { endgameClimb: "L4" },
    { events: [[3, 1, 8]] },
    { extra: true },
    { notes: "x".repeat(50001) },
  ]) {
    const data = { ...sample, ...patch };
    assert.equal(Value.Check(GameData, data), Object.keys(patch).length === 0);
    assert.equal(
      Value.Check(GameData, data),
      gameData2026Schema.safeParse(data).success,
    );
  }
});
import { game2026 } from "../dist/2026/index.js";
import { metrics } from "@lovat/games/2026";
test("every published metric has a calculation", () => {
  assert.deepEqual(
    game2026.descriptor.metrics.map((m) => m.id).sort(),
    Object.keys(metrics).sort(),
  );
});
import { ReportSubmission } from "@lovat/contracts/games/2026";
import { reportSchema } from "@lovat/api";
test("full Collection wire reports retain legacy validation", () => {
  const uuid = "00000000-0000-0000-0000-000000000000";
  const report = {
    uuid,
    scouterUuid: uuid,
    tournamentKey: "2026test",
    matchType: "QUALIFICATION",
    matchNumber: 1,
    teamNumber: 8033,
    startTime: 0,
    notes: "",
    events: [[0, 2, 8]],
    robotRoles: [],
    mobility: "NONE",
    beached: "NEITHER",
    feederTypes: [],
    intakeType: "GROUND",
    driverAbility: 3,
    disrupts: false,
    defenseEffectiveness: 1,
    scoresWhileMoving: false,
    autoClimb: "FAILED",
    endgameClimb: "L1",
  };
  assert.ok(Value.Check(ReportSubmission, report));
  for (const patch of [
    {},
    { uuid: "bad" },
    { teamNumber: 0 },
    { climbSide: "UNKNOWN" },
    { events: [[0, 13, 8, 0]] },
  ]) {
    const data = { ...report, ...patch };
    assert.equal(
      Value.Check(ReportSubmission, data),
      reportSchema.safeParse(data).success,
    );
  }
});
