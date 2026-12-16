import { StyleProp, Text, TextStyle } from "react-native";
import { colors, sizes } from "../../colors";

const Heading1Small = ({
  children,
  color,
  numberOfLines,
  style,
}: {
  children: React.ReactNode;
  color?: string;
  numberOfLines?: number;
  style?: StyleProp<TextStyle>;
}) => {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        {
          includeFontPadding: false,
          textAlign: "left",
          fontFamily: "Roboto_500Medium",
          fontSize: sizes["type/title/sm/size"],
          lineHeight: sizes["type/title/sm/line"],
          color: color ?? colors.onBackground.default,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
};

export default Heading1Small;
