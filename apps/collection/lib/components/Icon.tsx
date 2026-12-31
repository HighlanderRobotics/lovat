import React from "react";
import { View } from "react-native";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bomb,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleHelp,
  ArrowRight,
  Flag,
  History,
  Play,
  Settings,
  Shield,
  Square,
  Tent,
  Undo2,
  X,
} from "lucide-react-native";
import { palette } from "../colors";
import FrcCoral from "../../assets/frc_coral";
import FrcAlgae from "../../assets/frc_algae";
import FeedAlgae from "../../assets/feed_algae";

// Keep existing call-site names so only the artwork changes.
const standardIcons = {
  arrow_back_ios: ChevronLeft,
  arrow_forward_ios: ChevronRight,
  chevron_down: ChevronDown,
  chevron_right: ChevronRight,
  bomb: Bomb,
  camping: Tent,
  check: Check,
  close: X,
  conveyor_belt: ArrowRight,
  download: ArrowDownToLine,
  error: CircleAlert,
  flag: Flag,
  history: History,
  play_arrow: Play,
  settings: Settings,
  shield: Shield,
  stop: Square,
  undo: Undo2,
  upload: ArrowUpFromLine,
} as const;

export const Icon = ({
  name,
  color = palette["color/fg/primary"],
  size = 24,
}: {
  name: string;
  color?: string;
  size?: number;
}) => {
  if (!name) return null;
  const artwork =
    name === "frc_coral" ? (
      <FrcCoral color={color} width={size} height={size} />
    ) : name === "frc_algae" ? (
      <FrcAlgae color={color} width={size} height={size} />
    ) : name === "feeder" ? (
      <FeedAlgae color={color} width={size} height={size} />
    ) : null;
  const Glyph = standardIcons[name as keyof typeof standardIcons] ?? CircleHelp;
  return (
    <View
      accessible={false}
      pointerEvents="none"
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {artwork ?? (
        <Glyph size={size} color={color} strokeWidth={2} accessible={false} />
      )}
    </View>
  );
};
