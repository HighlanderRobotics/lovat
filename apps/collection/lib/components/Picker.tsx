import { Platform, Pressable, View } from "react-native";
import { colors, palette, sizes } from "../colors";
import { Key } from "react";
import * as Haptics from "expo-haptics";
import BodyMedium from "./text/BodyMedium";
import LabelSmall from "./text/LabelSmall";
import { SelectionIndicator } from "./Checkbox";

type UnkeyedPickerOption<T> = {
  label: string;
  description?: string;
  value: T;
  key?: undefined;
  disabled?: boolean;
};

type KeyedPickerOption<T> = UnkeyedPickerOption<T> & { key: Key };

export type PickerOption<T> =
  | (T extends Key ? UnkeyedPickerOption<T> : KeyedPickerOption<T>)
  | (KeyedPickerOption<T> & { disabled?: boolean });

type PickerProps<T> = {
  options: PickerOption<T>[];
  selected: T | T[];
  onChange: (value: T) => void;
  multiSelect?: boolean;
  style?: PickerStyle;
};

export type PickerStyle =
  "horizontal-group" | "vertical-group" | "inset-picker";

export function Picker<T = string>(props: PickerProps<T>) {
  const {
    options,
    selected,
    onChange,
    multiSelect = false,
    style = "horizontal-group",
  } = props;

  const isSelected = (value: T) => {
    if (multiSelect && Array.isArray(selected)) {
      return selected.includes(value);
    }
    return value === selected;
  };

  if (style === "inset-picker") {
    return (
      <View
        style={{
          borderRadius: sizes["radius/control"],
          overflow: "hidden",
        }}
      >
        {options.map((option, i) => {
          return (
            <Pressable
              key={option.key ?? option.value}
              disabled={option.disabled}
              onPress={() => {
                if (option.disabled) return;
                if (Platform.OS === "ios") {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }
                onChange(option.value);
              }}
              accessibilityRole={multiSelect ? "checkbox" : "radio"}
              accessibilityLabel={option.label}
              accessibilityState={{
                checked: isSelected(option.value),
                disabled: !!option.disabled,
              }}
              style={({ pressed }) => ({
                minHeight: 44,
                paddingHorizontal: 16,
                paddingTop: i === 0 ? 16 : 8,
                paddingBottom: i === options.length - 1 ? 16 : 8,
                backgroundColor:
                  palette[
                    pressed
                      ? "color/bg/list-pressed"
                      : isSelected(option.value)
                        ? "color/bg/list-selected"
                        : "color/bg/raised"
                  ],
              })}
            >
              <View
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "flex-start",
                  gap: 12,
                }}
              >
                <SelectionIndicator
                  type={multiSelect ? "checkbox" : "radio"}
                  selected={isSelected(option.value)}
                  disabled={option.disabled}
                />
                <View style={{ flex: 1 }}>
                  <LabelSmall
                    color={
                      option.disabled
                        ? colors.gray.hover
                        : colors.onBackground.default
                    }
                  >
                    {option.label}
                  </LabelSmall>
                  <BodyMedium
                    style={{
                      color: option.disabled
                        ? colors.gray.hover
                        : colors.body.default,
                    }}
                  >
                    {option.description}
                  </BodyMedium>
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    );
  } else if (style === "horizontal-group" || style === "vertical-group") {
    return (
      <View
        style={{
          flexDirection: style === "horizontal-group" ? "row" : "column",
          gap: 2,
          padding: 3,
          backgroundColor: palette["color/bg/field"],
          borderRadius: sizes["radius/control"],
          overflow: "hidden",
        }}
      >
        {options.map((option) => {
          return (
            <Pressable
              key={option.key ?? option.value}
              accessibilityRole={multiSelect ? "checkbox" : "radio"}
              accessibilityLabel={option.label}
              accessibilityState={{ checked: isSelected(option.value) }}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 44,
                paddingHorizontal: 12,
                paddingVertical: 8,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: sizes["radius/control-inner"],
                backgroundColor:
                  palette[
                    pressed
                      ? "color/bg/control-press"
                      : isSelected(option.value)
                        ? "color/bg/control-selected"
                        : "color/bg/field"
                  ],
              })}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onChange(option.value);
              }}
            >
              <LabelSmall>{option.label}</LabelSmall>
            </Pressable>
          );
        })}
      </View>
    );
  }
}
