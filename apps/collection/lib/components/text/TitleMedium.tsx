import { Text } from "react-native";
import { colors, sizes } from "../../colors";

const TitleMedium = ({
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
        fontSize: sizes["type/title/md/size"],
        lineHeight: sizes["type/title/md/line"],
        fontWeight: "500",
        color: color ?? colors.onBackground.default,
      }}
    >
      {children}
    </Text>
  );
};

export default TitleMedium;
