import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { beforeEach, expect, jest, test } from "@jest/globals";
import { CollectionModePicker } from "../../lib/collection/ui/CollectionModePicker";
import { SchedulePicker } from "../../lib/collection/ui/SchedulePicker";
import { ManualTargetSelection } from "../../lib/collection/ui/ManualTargetSelection";
import { FormScheduleSelection } from "../../lib/forms/FormScheduleSelection";
import {
  formMatchKey,
  formTarget,
} from "../../lib/collection/selectionDetails";
import { MatchType } from "../../lib/models/match";
import { AllianceColor } from "../../lib/models/AllianceColor";
import { useMatchScheduleStore } from "../../lib/services";
import { useTournamentStore } from "../../lib/storage/userStores";
import type { Form } from "../../lib/forms/model";

const event = "2027test";
const scout = "test-scouter";
const pit: Form = {
  id: "pit",
  name: "Pit scouting",
  target: "team",
  description: "",
  revision: "22222222-2222-4222-8222-222222222222",
  version: 1,
  questions: [],
  assignments: { "8033": [scout] },
  shifts: [],
};
const match: Form = {
  ...pit,
  id: "match",
  name: "Match notes",
  target: "match",
  shifts: [
    { start: 2, end: 2, level: "qualification", slots: { R1: [scout] } },
  ],
};
const identity = {
  tournamentKey: event,
  matchType: MatchType.Qualifier,
  matchNumber: 2,
};

beforeEach(() => {
  useTournamentStore.setState({
    value: {
      key: event,
      name: "Fixture",
      date: "2027-01-01",
      location: "Fixture",
    },
  });
  useMatchScheduleStore.setState({
    data: {
      tournamentKey: event,
      matches: [
        {
          matchNumber: 1,
          matchType: 0,
          teams: [{ number: 5, alliance: "red" }],
        },
        {
          matchNumber: 2,
          matchType: 0,
          teams: [
            { number: 8033, alliance: "red" },
            { number: 8433, alliance: "blue" },
          ],
        },
        {
          matchNumber: 1,
          matchType: 2,
          teams: [{ number: 99, alliance: "red" }],
        },
      ],
    },
  });
});

test("mode selector switches directly among forms and Lovat", async () => {
  function Workspace() {
    const [active, setActive] = useState<Form>();
    return (
      <CollectionModePicker
        forms={[pit, match]}
        activeForm={active}
        onChange={setActive}
      />
    );
  }
  await render(<Workspace />);
  await fireEvent.press(
    screen.getByRole("button", { name: "Switch scouting mode" }),
  );
  await fireEvent.press(screen.getByRole("radio", { name: "Pit scouting" }));
  expect(screen.getByText("Pit scouting")).toBeOnTheScreen();
  await fireEvent.press(
    screen.getByRole("button", { name: "Switch scouting mode" }),
  );
  await fireEvent.press(screen.getByRole("radio", { name: "Match notes" }));
  expect(screen.getByText("Match notes")).toBeOnTheScreen();
  await fireEvent.press(
    screen.getByRole("button", { name: "Switch scouting mode" }),
  );
  await fireEvent.press(screen.getByRole("radio", { name: "Lovat" }));
  expect(screen.getByText("Lovat")).toBeOnTheScreen();
}, 15000);

test("shared schedule selection expands, searches, and updates the selected row", async () => {
  const options = Array.from({ length: 10 }, (_, i) => ({
    value: String(i + 1),
    label: "Qualifier " + (i + 1),
    description: "Team " + (1000 + i),
  }));
  function Selection() {
    const [selected, setSelected] = useState("1");
    return (
      <SchedulePicker
        label="Match"
        options={options}
        selected={selected}
        onChange={setSelected}
      />
    );
  }
  await render(<Selection />);
  expect(screen.getByRole("radio", { name: "Qualifier 1" })).toBeChecked();
  await fireEvent.press(screen.getByText("Change match"));
  await fireEvent.changeText(
    screen.getByPlaceholderText("Search match"),
    "1006",
  );
  expect(screen.queryByRole("radio", { name: "Qualifier 1" })).toBeNull();
  await fireEvent.press(screen.getByRole("radio", { name: "Qualifier 7" }));
  expect(screen.getByRole("radio", { name: "Qualifier 7" })).toBeChecked();
  expect(screen.queryByPlaceholderText("Search match")).toBeNull();
});

test("form schedule uses assigned matches and resets the target on match changes", async () => {
  const changed = jest.fn();
  await render(
    <FormScheduleSelection
      event={event}
      scout={scout}
      form={match}
      catalogTeams={[]}
      onChanged={changed}
    />,
  );
  expect(screen.queryByRole("radio", { name: "Practice 1" })).toBeNull();
  await fireEvent.press(screen.getByRole("radio", { name: "Qualifier 2" }));
  await fireEvent.press(screen.getByRole("radio", { name: "8033" }));
  expect(changed).toHaveBeenLastCalledWith({
    teamNumber: 8033,
    matchIdentity: identity,
  });
  await fireEvent.press(screen.getByText("Change match"));
  await fireEvent.press(screen.getByRole("radio", { name: "Qualifier 1" }));
  expect(changed).toHaveBeenLastCalledWith(null);
});

test("manual match inputs share alliance-aware cached teams and omit practice for forms", async () => {
  const changed = jest.fn();
  await render(<ManualTargetSelection kind="match" onChanged={changed} />);
  expect(screen.queryByRole("radio", { name: "Practice" })).toBeNull();
  await fireEvent.press(screen.getByRole("radio", { name: "Red" }));
  await fireEvent.changeText(screen.getByPlaceholderText("Match number"), "2");
  await fireEvent.press(screen.getByRole("radio", { name: "8033" }));
  expect(changed).toHaveBeenLastCalledWith({
    teamNumber: 8033,
    matchIdentity: identity,
    allianceColor: AllianceColor.Red,
  });
  await fireEvent.press(screen.getByRole("radio", { name: "Blue" }));
  expect(changed).toHaveBeenLastCalledWith(null);
  await fireEvent.press(screen.getByRole("radio", { name: "8433" }));
  expect(changed).toHaveBeenLastCalledWith({
    teamNumber: 8433,
    matchIdentity: identity,
    allianceColor: AllianceColor.Blue,
  });
});

test("manual team and alliance targets need no irrelevant fields", async () => {
  const changed = jest.fn();
  const view = await render(
    <ManualTargetSelection kind="team" onChanged={changed} />,
  );
  expect(screen.queryByPlaceholderText("Match number")).toBeNull();
  await fireEvent.changeText(screen.getByPlaceholderText("8033"), "0");
  expect(changed).toHaveBeenLastCalledWith(null);
  await fireEvent.changeText(screen.getByPlaceholderText("8033"), "8033");
  expect(changed).toHaveBeenLastCalledWith({ teamNumber: 8033 });
  await view.unmount();
  await render(<ManualTargetSelection kind="alliance" onChanged={changed} />);
  expect(screen.queryByPlaceholderText("8033")).toBeNull();
  await fireEvent.changeText(screen.getByPlaceholderText("Match number"), "2");
  await fireEvent.press(screen.getByRole("radio", { name: "Red" }));
  expect(changed).toHaveBeenLastCalledWith({
    matchIdentity: identity,
    allianceColor: AllianceColor.Red,
  });
});

test("manual selections convert to unchanged API targets and never emit practice form keys", () => {
  expect(formTarget("team", { teamNumber: 8033 })).toEqual({
    team: 8033,
    match: null,
    alliance: null,
  });
  expect(
    formTarget("match", {
      matchIdentity: identity,
      teamNumber: 8033,
      allianceColor: AllianceColor.Red,
    }),
  ).toEqual({ team: 8033, match: event + "_qm2", alliance: null });
  expect(
    formTarget("alliance", {
      matchIdentity: { ...identity, matchType: MatchType.Elimination },
      allianceColor: AllianceColor.Blue,
    }),
  ).toEqual({ team: null, match: event + "_em2", alliance: "blue" });
  expect(
    formMatchKey({ ...identity, matchType: MatchType.Practice }),
  ).toBeNull();
});
