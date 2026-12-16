import { Text } from "react-native";
import { colors, sizes } from "../../colors";
import React from "react";

const BodyMedium = ({
  children,
  color,
  style,
  ...props
}: {
  children: React.ReactNode;
  color?: string;
  style?: React.ComponentProps<typeof Text>["style"];
} & React.ComponentProps<typeof Text>) => {
  return (
    <Text
      style={[
        {
          includeFontPadding: false,
          textAlign: "left",
          fontFamily: "Roboto_400Regular",
          fontSize: sizes["type/body/size"],
          lineHeight: sizes["type/body/line"],
          color: color ?? colors.body.default,
        },
        style,
      ]}
      {...props}
    >
      {children}
    </Text>
  );
};

export default BodyMedium;
