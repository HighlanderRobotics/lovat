import React from "react";
import { expect, jest, test } from "@jest/globals";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { IconButton } from "../../lib/components/IconButton";

jest.unmock("../../lib/components/Icon");

test("Lucide icon buttons keep their accessible name and press behavior", async () => {
  const press = jest.fn();
  await render(<IconButton label="History" icon="history" onPress={press} />);
  await fireEvent.press(screen.getByRole("button", { name: "History" }));
  expect(press).toHaveBeenCalledTimes(1);
});
