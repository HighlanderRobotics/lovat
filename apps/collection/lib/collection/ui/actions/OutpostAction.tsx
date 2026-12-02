import { palette } from "../../../colors";
import { figmaDimensionsToFieldInsets } from "../../util";
import { FieldElement } from "../FieldElement";
import { GameAction } from "../GameAction";

export function OutpostAction({
  setOverlay,
}: {
  setOverlay: (value: boolean) => void;
}) {
  return (
    <FieldElement
      edgeInsets={figmaDimensionsToFieldInsets({
        x: 9.5,
        y: 252.5,
        width: 78,
        height: 76,
      })}
    >
      <GameAction
        label="Open outpost actions"
        onPress={() => setOverlay(true)}
        color={palette["color/zone/amber"]}
        icon="flag"
        iconSize={48}
      />
    </FieldElement>
  );
}
