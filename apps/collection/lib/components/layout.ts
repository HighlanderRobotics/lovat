import { StyleSheet } from "react-native";
import { palette, radii } from "../colors";

export const layout = {
  gutter: 24,
  contentWidth: 520,
  sectionGap: 24,
  fieldGap: 8,
} as const;
export const surfaces = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: radii["radius/lg"],
    borderWidth: 1,
    borderColor: palette["color/border/subtle"],
    backgroundColor: palette["color/bg/raised"],
  },
});
