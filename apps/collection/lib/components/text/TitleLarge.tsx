import { Text } from "react-native";
import { colors, sizes } from "../../colors";

const TitleLarge = ({
  children,
  color,
}: {
  children: React.ReactNode;
  color?: string;
}) => {
  return (
    <Text
      style={{
        fontFamily: "Roboto_500Medium",
        fontSize: sizes["type/title/lg/size"],
        lineHeight: sizes["type/title/lg/line"],
        fontWeight: "500",
        color: color ?? colors.onBackground.default,
      }}
    >
      {children}
    </Text>
  );
};

export default TitleLarge;
