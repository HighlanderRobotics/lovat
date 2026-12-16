import { palette } from "../../../colors";
import { MatchEventPosition } from "../../MatchEventPosition";
import { MatchEventType } from "../../MatchEventType";
import { useReportStateStore } from "../../reportStateStore";
import { figmaDimensionsToFieldInsets } from "../../util";
import { FieldElement } from "../FieldElement";
import { GameAction } from "../GameAction";

export function DepotIntakeAction() {
  const reportState = useReportStateStore();

  return (
    <FieldElement
      edgeInsets={figmaDimensionsToFieldInsets({
        x: 9.5,
        y: 54.5,
        width: 70,
        height: 74,
      })}
    >
      <GameAction
        label="Intake from depot"
        onPress={() =>
          reportState.addEvent({
            type: MatchEventType.Intake,
            position: MatchEventPosition.Depot,
          })
        }
        color={palette["color/zone/amber"]}
        icon="upload"
        iconSize={48}
      />
    </FieldElement>
  );
}

export function NeutralZoneAutoIntakeAction() {
  const reportState = useReportStateStore();

  return (
    <FieldElement
      edgeInsets={figmaDimensionsToFieldInsets({
        x: 247.5,
        y: 12.5,
        width: 132.66,
        height: 311,
      })}
    >
      <GameAction
        label="Intake in neutral zone"
        onPress={() =>
          reportState.addEvent({
            type: MatchEventType.Intake,
            position: MatchEventPosition.NeutralZone,
          })
        }
        color={palette["color/zone/amber"]}
        icon="upload"
        iconSize={48}
      />
    </FieldElement>
  );
}
