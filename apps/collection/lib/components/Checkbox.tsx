import { StyleProp, View, ViewStyle } from "react-native";
import { colors, palette, sizes } from "../colors";
import { Checkbox as MagnoliaCheckbox } from "@highlanderrobotics/magnolia-react-native/v2";
import Svg, { Path } from "react-native-svg";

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
        <Svg width={20} height={20} viewBox="0 0 24 24">
          <Path
            d="M5 12l4 4L19 6"
            fill="none"
            stroke={colors.background.default}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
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
