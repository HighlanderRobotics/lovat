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
          borderWidth: 1,
          borderColor: palette["color/border/subtle"],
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
                paddingVertical: 12,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: palette["color/border/subtle"],
                backgroundColor:
                  palette[
                    pressed
                      ? "color/bg/list-pressed"
                      : isSelected(option.value)
                        ? "color/bg/accent-subtle"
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
                    style={{ lineHeight: sizes["size/checkbox"] }}
                    color={
                      option.disabled
                        ? palette["color/fg/disabled"]
                        : colors.onBackground.default
                    }
                  >
                    {option.label}
                  </LabelSmall>
                  {!!option.description && (
                    <BodyMedium
                      style={{
                        color: option.disabled
                          ? palette["color/fg/disabled"]
                          : colors.body.default,
                      }}
                    >
                      {option.description}
                    </BodyMedium>
                  )}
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
          gap: 4,
          padding: 4,
          borderWidth: 1,
          borderColor: palette["color/border/subtle"],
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
                      ? isSelected(option.value)
                        ? "color/bg/primary-press"
                        : "color/bg/control-press"
                      : isSelected(option.value)
                        ? "color/bg/accent-strong"
                        : "color/bg/field"
                  ],
              })}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onChange(option.value);
              }}
            >
              <LabelSmall
                color={
                  isSelected(option.value)
                    ? palette["color/fg/on-accent"]
                    : palette["color/fg/secondary"]
                }
                style={{
                  fontSize: sizes["type/label/size"],
                  lineHeight: sizes["type/label/line"],
                  textAlign: "center",
                  flexShrink: 1,
                }}
              >
                {option.label}
              </LabelSmall>
            </Pressable>
          );
        })}
      </View>
    );
  }
}
