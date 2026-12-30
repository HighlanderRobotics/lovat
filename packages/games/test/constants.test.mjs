import test from "node:test";
import assert from "node:assert/strict";
import { season2026 } from "@lovat/games";
import * as game from "@lovat/games/2026";
test("2026 wire indices remain stable across seasons", () => {
  assert.equal(game, season2026);
  assert.deepEqual(
    game.eventActions,
    "START_SCORING STOP_SCORING START_MATCH START_CAMPING STOP_CAMPING START_DEFENDING STOP_DEFENDING INTAKE OUTTAKE DISRUPT CROSS CLIMB START_FEEDING STOP_FEEDING".split(
      " ",
    ),
  );
  assert.deepEqual(
    game.eventPositions,
    "LEFT_TRENCH LEFT_BUMP HUB RIGHT_TRENCH RIGHT_BUMP NEUTRAL_ZONE DEPOT OUTPOST NONE".split(
      " ",
    ),
  );
  assert.deepEqual(
    Object.keys(game.rules2026.endgamePoints),
    game.endgameClimb,
  );
});
