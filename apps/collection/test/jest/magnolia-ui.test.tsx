import React, { useState } from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { expect, jest, test } from "@jest/globals";
import TextField from "../../lib/components/TextField";
import { Picker } from "../../lib/components/Picker";
import { Checkbox } from "../../lib/components/Checkbox";

test("single-line Magnolia fields use native vertical centering while editing", async () => {
  const submit = jest.fn();
  function Form() {
    const [value, setValue] = useState("");
    return (
      <TextField
        label="Match number"
        placeholder="Match number"
        value={value}
        keyboardType="number-pad"
        returnKeyType="done"
        onChangeText={setValue}
        onSubmitEditing={submit}
      />
    );
  }
  await render(<Form />);
  const empty = screen.getByPlaceholderText("Match number");
  expect(StyleSheet.flatten(empty.props.style)).toMatchObject({
    textAlign: "left",
    textAlignVertical: "center",
    lineHeight: undefined,
    borderWidth: 1,
  });
  await fireEvent(empty, "focus");
  await fireEvent.changeText(empty, "42");
  const entered = screen.getByDisplayValue("42");
  expect(StyleSheet.flatten(entered.props.style)).toMatchObject({
    textAlignVertical: "center",
    lineHeight: undefined,
    borderWidth: 1,
  });
  await fireEvent(screen.getByDisplayValue("42"), "submitEditing");
  expect(submit).toHaveBeenCalledTimes(1);
});

test("multiline Magnolia notes stay top aligned and keep their line spacing", async () => {
  await render(<TextField multiline placeholder="Notes" />);
  const notes = screen.getByPlaceholderText("Notes");
  expect(StyleSheet.flatten(notes.props.style)).toMatchObject({
    textAlignVertical: "top",
    lineHeight: expect.any(Number),
  });
  expect(notes.props.scrollEnabled).toBe(false);
});

test("inset choices return selected values and ignore disabled options", async () => {
  const first = "first";
  const second = "second";
  const choose = jest.fn();
  await render(
    <Picker
      style="inset-picker"
      options={[
        { label: "First", value: first },
        { label: "Second", value: second, disabled: true },
      ]}
      selected={second}
      onChange={choose}
    />,
  );
  await fireEvent.press(screen.getByRole("radio", { name: "Second" }));
  expect(choose).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("radio", { name: "First" }));
  expect(choose).toHaveBeenCalledWith(first);
});

test("Magnolia checkboxes preserve controlled toggle values", async () => {
  function Form() {
    const [checked, setChecked] = useState(false);
    return (
      <Checkbox label="Robot broke" checked={checked} onChange={setChecked} />
    );
  }
  await render(<Form />);
  await fireEvent.press(screen.getByRole("checkbox", { name: "Robot broke" }));
  expect(screen.getByRole("checkbox", { name: "Robot broke" })).toBeChecked();
  await fireEvent.press(screen.getByRole("checkbox", { name: "Robot broke" }));
  expect(
    screen.getByRole("checkbox", { name: "Robot broke" }),
  ).not.toBeChecked();
});
