import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { palette } from "../colors";
import Heading1Small from "./text/Heading1Small";

export const NavBar = (props: NavBarProps) => {
  const { title, left, right, bottom } = props;

  return (
    <View
      style={{
        flexDirection: "row",
        backgroundColor: palette["color/bg/base"],
      }}
    >
      <SafeAreaView
        edges={["top", "left", "right"]}
        style={{
          flex: 1,
          flexDirection: "row",
        }}
      >
        <View
          style={{
            flex: 1,
            paddingTop: 8,
            paddingBottom: 8,
            paddingHorizontal: 24,
            position: "relative",
            borderBottomColor: palette["color/border/subtle"],
            borderBottomWidth: 1,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View style={{ width: 44, alignItems: "flex-start" }}>{left}</View>
            <View
              style={{
                flex: 1,
                minWidth: 0,
                paddingHorizontal: 12,
                alignItems: "center",
              }}
            >
              <Heading1Small
                numberOfLines={1}
                style={{ textAlign: "center", alignSelf: "stretch" }}
              >
                {title}
              </Heading1Small>
            </View>
            <View style={{ width: 44, alignItems: "flex-end" }}>{right}</View>
          </View>
          {bottom}
        </View>
      </SafeAreaView>
    </View>
  );
};

type NavBarProps = {
  title: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  bottom?: React.ReactNode;
};
