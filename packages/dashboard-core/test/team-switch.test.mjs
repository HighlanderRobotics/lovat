import { test } from "node:test";
import assert from "node:assert/strict";
import { readTeamSwitchOptions } from "../dist/index.js";
test("team-switch choices require the two pilot teams and valid roles", () => {
  const a = { number: 8033, name: "Highlander Robotics", role: "SCOUTING_LEAD" };
  const b = { number: 8433, name: "Highlander Fource", role: "ANALYST" };
  assert.deepEqual(readTeamSwitchOptions([a,b]), [a,b]);
  assert.equal(readTeamSwitchOptions([a]), undefined);
  assert.equal(readTeamSwitchOptions([a,a]), undefined);
  assert.equal(readTeamSwitchOptions([a,{...b,number:254}]), undefined);
  assert.equal(readTeamSwitchOptions([a,{...b,role:"owner"}]), undefined);
  assert.equal(readTeamSwitchOptions(null), undefined);
});
