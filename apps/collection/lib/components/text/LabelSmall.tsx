import { StyleProp, Text, TextStyle } from "react-native";
import { colors, sizes } from "../../colors";

const LabelSmall = ({
  children,
  color,
  style,
}: {
  children: React.ReactNode;
  color?: string;
  style?: StyleProp<TextStyle>;
}) => {
  return (
    <Text
      style={[
        {
          includeFontPadding: false,
          textAlign: "left",
          fontFamily: "Roboto_500Medium",
          fontSize: sizes["type/label/sm/size"],
          lineHeight: sizes["type/label/sm/line"],
          color: color ?? colors.onBackground.default,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
};

export default LabelSmall;
