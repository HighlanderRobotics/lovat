import { Text } from "react-native";
import { colors, sizes } from "../../colors";

const LabelSmall = ({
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
        fontSize: sizes["type/label/sm/size"],
        lineHeight: sizes["type/label/sm/line"],
        color: color ?? colors.onBackground.default,
      }}
    >
      {children}
    </Text>
  );
};

export default LabelSmall;
