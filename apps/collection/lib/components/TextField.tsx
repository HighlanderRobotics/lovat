import { KeyboardTypeOptions, TextInput } from "react-native";
import {
  ComponentProps,
  ComponentRef,
  forwardRef,
  ForwardRefRenderFunction,
} from "react";
import {
  MagnoliaProvider,
  TextField as MagnoliaTextField,
} from "@highlanderrobotics/magnolia-react-native/v2";
import { palette } from "../colors";

type TextInputProps = {
  label?: string;
  density?: "comfortable" | "compact";
  placeholder?: string;
  autoFocus?: boolean;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  autoCorrect?: boolean;
  returnKeyType?: "done" | "go" | "next" | "search" | "send";
  onChangeText?: (text: string) => void;
  onSubmitEditing?: () => void;
  editable?: boolean;
  error?: boolean;
  value?: string;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
};

const TextField: ForwardRefRenderFunction<
  ComponentRef<typeof TextInput>,
  TextInputProps
> = (
  {
    label,
    density = "comfortable",
    placeholder = "",
    autoFocus,
    autoCapitalize,
    autoCorrect,
    returnKeyType,
    onChangeText,
    onSubmitEditing,
    editable = true,
    error,
    value,
    keyboardType,
    multiline,
    onFocus,
    onBlur,
  },
  ref,
) => {
  return (
    <MagnoliaProvider density={density} fontFamily="Roboto_400Regular">
      <MagnoliaTextField
        label={label ?? placeholder}
        style={{
          textAlign: "left",
          textAlignVertical: multiline ? "top" : "center",
          includeFontPadding: false,
          // Use native font metrics for the single-line placeholder and value.
          // Magnolia's body line height is still useful for growing notes.
          ...(!multiline ? { lineHeight: undefined } : {}),
          // A stable border keeps the text inset fixed when focus changes.
          borderWidth: 1,
          ...(error ? { borderColor: palette["color/border/danger"] } : {}),
        }}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        returnKeyType={returnKeyType}
        keyboardType={keyboardType}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
        editable={editable}
        // Magnolia 2.0 types predate RN 0.88's host-instance ref types.
        // The library forwards this ref unchanged to its editable TextInput.
        ref={ref as unknown as ComponentProps<typeof MagnoliaTextField>["ref"]}
        onFocus={onFocus}
        onBlur={onBlur}
        submitBehavior={multiline ? "newline" : "blurAndSubmit"}
        value={value}
        multiline={multiline}
        // Let the form own scrolling while multiline fields grow with their text.
        scrollEnabled={multiline ? false : undefined}
      />
    </MagnoliaProvider>
  );
};

export default forwardRef(TextField);
