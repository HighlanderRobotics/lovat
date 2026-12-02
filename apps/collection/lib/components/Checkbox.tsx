import { StyleProp, View, ViewStyle } from "react-native";
import { colors, palette, sizes } from "../colors";
import { Checkbox as MagnoliaCheckbox } from "@highlanderrobotics/magnolia-react-native/v2";
import { Check } from "lucide-react-native";

export const Checkbox = (props: {
  label: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
}) => (
  <MagnoliaCheckbox
    label={props.label}
    checked={props.checked}
    onCheckedChange={props.onChange}
  />
);

type SelectionIndicatorProps = {
  type: "checkbox" | "radio";
  selected: boolean;
  disabled?: boolean;
};

export const SelectionIndicator = (props: SelectionIndicatorProps) => {
  const unCheckedStyle: StyleProp<ViewStyle> = {
    backgroundColor: colors.secondaryContainer.default,
    borderColor:
      palette[props.disabled ? "color/border/subtle" : "color/border/default"],
    borderWidth: 1,
  };

  const checkedStyle: StyleProp<ViewStyle> = {
    backgroundColor: props.disabled
      ? colors.victoryPurple.faded
      : colors.victoryPurple.default,
  };

  return (
    <View
      style={[
        props.selected ? checkedStyle : unCheckedStyle,
        {
          width: sizes["size/checkbox"],
          height: sizes["size/checkbox"],
          flexShrink: 0,
          borderRadius: props.type === "checkbox" ? 4 : 999,
          alignItems: "center",
          justifyContent: "center",
        },
      ]}
    >
      {props.selected && props.type === "checkbox" && (
        <Check
          size={16}
          color={colors.background.default}
          strokeWidth={2.5}
          accessible={false}
        />
      )}
      {props.selected && props.type === "radio" && (
        <View
          style={{
            height: 8,
            width: 8,
            borderRadius: 4,
            backgroundColor: colors.background.default,
          }}
        />
      )}
    </View>
  );
};
