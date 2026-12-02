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
          fontFamily: "Roboto_400Regular",
          fontSize: sizes["type/body/sm/size"],
          lineHeight: sizes["type/body/sm/line"],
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
