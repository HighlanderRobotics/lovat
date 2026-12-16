import { StyleProp, Text, TextStyle } from "react-native";
import { colors, sizes } from "../../colors";

const TitleMedium = ({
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
          fontSize: sizes["type/title/md/size"],
          lineHeight: sizes["type/title/md/line"],
          color: color ?? colors.onBackground.default,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
};

export default TitleMedium;
