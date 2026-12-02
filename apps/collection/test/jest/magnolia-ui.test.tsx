import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { expect, jest, test } from "@jest/globals";
import TextField from "../../lib/components/TextField";
import { Picker } from "../../lib/components/Picker";
import { Checkbox } from "../../lib/components/Checkbox";

test("Magnolia fields retain controlled editing and native submit callbacks", async () => {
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
  await fireEvent.changeText(screen.getByPlaceholderText("Match number"), "42");
  expect(screen.getByDisplayValue("42")).toBeOnTheScreen();
  await fireEvent(screen.getByDisplayValue("42"), "submitEditing");
  expect(submit).toHaveBeenCalledTimes(1);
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
