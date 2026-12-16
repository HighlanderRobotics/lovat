import { palette, radii } from "../../../colors";
import { TouchableOpacity } from "react-native";
import { MatchEventType } from "../../MatchEventType";
import { useReportStateStore } from "../../reportStateStore";
import { figmaDimensionsToFieldInsets } from "../../util";
import { FieldElement } from "../FieldElement";
import { Icon } from "../../../components/Icon";
import { useState } from "react";
import * as Haptics from "expo-haptics";
import { MatchEventPosition } from "../../MatchEventPosition";

export function CampAction() {
  const reportState = useReportStateStore();
  const [isCamping, setIsCamping] = useState(false);

  return (
    <FieldElement
      edgeInsets={figmaDimensionsToFieldInsets({
        x: 441.5,
        y: 12.5,
        width: 85,
        height: 311,
      })}
    >
      <TouchableOpacity
        onLongPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          reportState.addEvent({
            type: MatchEventType.StartCamping,
            position: MatchEventPosition.None,
            timestamp: Date.now() - 150,
          });
          setIsCamping(true);
        }}
        onPressOut={() => {
          if (isCamping) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            reportState.addEvent({
              type: MatchEventType.StopCamping,
              position: MatchEventPosition.None,
            });
            setIsCamping(false);
          }
        }}
        delayLongPress={150}
        style={{
          height: "100%",
          width: "100%",
          borderRadius: radii["radius/md"],
          position: "relative",
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: isCamping
            ? `${palette["color/zone/blue"]}b2`
            : `${palette["color/zone/blue"]}4d`,
        }}
        activeOpacity={1}
      >
        <Icon
          name="camping"
          color={
            isCamping ? palette["color/bg/canvas"] : palette["color/zone/blue"]
          }
          size={48}
        />
      </TouchableOpacity>
    </FieldElement>
  );
}
