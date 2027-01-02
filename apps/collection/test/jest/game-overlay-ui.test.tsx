import React from "react";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expect, jest, test } from "@jest/globals";
import { router } from "expo-router";
import { Game } from "../../lib/collection/ui/Game";
import { GameViewTemplate } from "../../lib/collection/ui/GameViewTemplate";
import { PreMatchActions } from "../../lib/collection/ui/actions/PreMatchActions";
import { useReportStateStore } from "../../lib/collection/reportStateStore";
import {
  useTeamStore,
  useTrainingModeStore,
} from "../../lib/storage/userStores";
import { meta } from "./fixtures";
import { MatchEventType } from "../../lib/collection/MatchEventType";
import { MatchEventPosition } from "../../lib/collection/MatchEventPosition";

jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));
jest.mock("@react-native-menu/menu", () => ({ MenuView: () => null }));
jest.mock("../../lib/training/TrainingReadyButton", () => ({
  TrainingReadyButton: () => null,
}));

test("closed outpost actions leave no hidden touch controls over the field", async () => {
  useTeamStore.setState({ number: null, code: "" });
  useReportStateStore.getState().scoutMatch(meta);
  const setOverlay = jest.fn<(value: boolean) => void>();
  const props = {
    field: <PreMatchActions />,
    gamePhaseMessage: "Pre-Match",
    setOverlay,
    onEnd: jest.fn(),
    onRestart: jest.fn(),
  };
  const view = await render(<GameViewTemplate {...props} overlay={false} />);
  expect(
    screen.queryByLabelText("Close Overlay", { includeHiddenElements: true }),
  ).toBeNull();
  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "Start position Hub" }));
  expect(
    screen.getByRole("button", { name: "Start position Hub" }),
  ).toBeSelected();
  await view.rerender(<GameViewTemplate {...props} overlay />);
  await userEvent.setup().press(screen.getByLabelText("Close Overlay"));
  expect(setOverlay).toHaveBeenCalledWith(false);
  setOverlay.mockClear();
  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "Intake from outpost" }));
  expect(useReportStateStore.getState().events).toEqual([
    expect.objectContaining({
      type: MatchEventType.Intake,
      position: MatchEventPosition.Outpost,
    }),
  ]);
  expect(setOverlay).toHaveBeenCalledWith(false);
  await view.rerender(<GameViewTemplate {...props} overlay={false} />);
  expect(
    screen.queryByLabelText("Close Overlay", { includeHiddenElements: true }),
  ).toBeNull();
});

test("pre-match no-show skips the field and continues without a start position", async () => {
  useTeamStore.setState({ number: null, code: "" });
  useTrainingModeStore.setState({ value: false });
  useReportStateStore.getState().scoutMatch(meta);
  const onEnd = jest.fn();
  await render(
    <GameViewTemplate
      field={<PreMatchActions />}
      gamePhaseMessage="Pre-Match"
      overlay={false}
      setOverlay={jest.fn()}
      onEnd={onEnd}
      onRestart={jest.fn()}
      startEnabled={false}
    />,
  );
  const user = userEvent.setup();
  expect(screen.getByRole("button", { name: "Start match" })).toBeDisabled();
  await user.press(screen.getByRole("checkbox", { name: "No show" }));
  expect(useReportStateStore.getState().noShow).toBe(true);
  expect(
    screen.queryByRole("button", { name: "Start position Hub" }),
  ).toBeNull();
  expect(
    screen.getByRole("button", { name: "Submit no-show report" }),
  ).toBeEnabled();
  await user.press(screen.getByRole("checkbox", { name: "No show" }));
  expect(useReportStateStore.getState().noShow).toBe(false);
  expect(
    screen.getByRole("button", { name: "Start position Hub" }),
  ).toBeTruthy();
  await user.press(screen.getByRole("checkbox", { name: "No show" }));
  await user.press(
    screen.getByRole("button", { name: "Submit no-show report" }),
  );
  expect(onEnd).toHaveBeenCalledTimes(1);
  expect(useReportStateStore.getState().exportScoutReport()?.noShow).toBe(true);
  expect(useReportStateStore.getState().startTimestamp).toBeDefined();
  expect(screen.queryByRole("checkbox", { name: "No show" })).toBeNull();
});

test("confirmed no-show opens the actual submission route, not post-match", async () => {
  useTeamStore.setState({ number: null, code: "" });
  useTrainingModeStore.setState({ value: false });
  useReportStateStore.getState().scoutMatch(meta);
  jest.mocked(router.replace).mockClear();
  await render(<Game />);
  const user = userEvent.setup();
  await user.press(screen.getByRole("checkbox", { name: "No show" }));
  await user.press(
    screen.getByRole("button", { name: "Submit no-show report" }),
  );
  expect(router.replace).toHaveBeenCalledWith("/game/submit");
  expect(router.replace).not.toHaveBeenCalledWith("/game/post-match");
  expect(useReportStateStore.getState().exportScoutReport()?.noShow).toBe(true);
});
