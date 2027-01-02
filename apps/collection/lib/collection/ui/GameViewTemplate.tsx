import { TrainingReadyButton } from "../../training/TrainingReadyButton";
import { Pressable, View, TouchableOpacity } from "react-native";
import { colors, palette, radii } from "../../colors";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  FieldImage,
  fieldHeight,
  fieldWidth,
} from "../../components/FieldImage";
import { Text } from "react-native";
import LabelSmall from "../../components/text/LabelSmall";
import {
  AllianceColor,
  getAllianceColorDescription,
} from "../../models/AllianceColor";
import { IconButton } from "../../components/IconButton";
import { Checkbox } from "../../components/Checkbox";
import { useTrainingModeStore } from "../../storage/userStores";
import * as Haptics from "expo-haptics";
import { GameTimer } from "./GameTimer";
import { MatchScoreWidget } from "./MatchScoreWidget";
import { MenuView } from "@react-native-menu/menu";
import { useReportStateStore } from "../reportStateStore";
import React from "react";
import { Icon } from "../../components/Icon";
import { MatchEventType } from "../MatchEventType";
import { MatchEventPosition } from "../MatchEventPosition";

export const GameViewTemplate = (props: {
  field: React.ReactNode;
  topLeftReplacement?: React.ReactNode;
  gamePhaseMessage: string;
  startEnabled?: boolean;
  overlay: boolean;
  setOverlay: (value: boolean) => void;
  onEnd: () => void;
  onRestart: () => void;
}) => {
  const reportState = useReportStateStore();
  const { gamePhaseMessage, field, startEnabled } = props;
  const localPractice = useTrainingModeStore((state) => state.value);
  const canMarkNoShow =
    !reportState.startTimestamp &&
    !reportState.meta?.collection?.trainingAttemptUuid &&
    !localPractice;
  const noShow = canMarkNoShow && reportState.noShow;
  if (!reportState.meta) return null;

  return (
    <>
      <GameViewOverlay overlay={props.overlay} setOverlay={props.setOverlay} />
      <View
        style={{
          backgroundColor: colors.secondaryContainer.default,
          paddingVertical: 7,
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <SafeAreaView
          // This landscape screen hides the status bar. A portrait top inset can
          // otherwise remain here during the first orientation transition.
          edges={["left", "right"]}
          style={{
            flex: 1,
            // Keep the icons and their expanded touch areas inside the safe edges.
            paddingHorizontal: 28,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          {/* Left as null incase something should be added here */}
          {props.topLeftReplacement ?? (
            <View
              style={{
                flex: 1,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <IconButton
                icon="undo"
                label="Undo"
                color={colors.onBackground.default}
                disabled={reportState.events.length === 0}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  reportState.undoEvent();
                }}
              />
              <MatchScoreWidget />
            </View>
          )}

          {canMarkNoShow && (
            <Checkbox
              label="No show"
              checked={reportState.noShow}
              onChange={reportState.setNoShow}
            />
          )}

          <View
            style={{ alignItems: "flex-end", gap: 2, flex: 1, marginRight: 13 }}
          >
            <View
              style={{
                backgroundColor: getAllianceColorDescription(
                  reportState?.meta.allianceColor ?? AllianceColor.Red,
                ).backgroundColor,
                borderRadius: 4,
                paddingHorizontal: 6,
                paddingVertical: 2,
              }}
            >
              <Text
                style={{
                  color: getAllianceColorDescription(
                    reportState?.meta.allianceColor ?? AllianceColor.Red,
                  ).foregroundColor,
                  fontFamily: "Roboto_500Medium",
                  fontSize: 12,
                  lineHeight: 16,
                  includeFontPadding: false,
                }}
              >
                {reportState?.meta.teamNumber}
              </Text>
            </View>
            <LabelSmall
              color={colors.body.default}
              style={{ textAlign: "right" }}
            >
              {gamePhaseMessage} •{" "}
              <GameTimer startTime={reportState?.startTimestamp} />
            </LabelSmall>
          </View>

          {!reportState?.startTimestamp &&
            (reportState.meta?.collection?.trainingAttemptUuid ? (
              <TrainingReadyButton />
            ) : (
              <IconButton
                label={noShow ? "Continue to post match" : "Start match"}
                icon={noShow ? "arrow_forward_ios" : "play_arrow"}
                color={colors.onBackground.default}
                size={30}
                disabled={!startEnabled && !noShow}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

                  reportState.initializeMatchTimestamp();
                  if (noShow) {
                    // A confirmed absent robot has no performance to record.
                    // Use the ordinary lifecycle so offline retries are unchanged.
                    props.onEnd();
                  }
                }}
              />
            ))}

          {reportState?.startTimestamp &&
            !reportState.meta?.collection?.trainingAttemptUuid && (
              <MenuView
                isAnchoredToRight
                shouldOpenOnLongPress={false}
                actions={[
                  { id: "end", title: "End match" },
                  { id: "restart", title: "Restart match" },
                ]}
                onPressAction={({ nativeEvent }) => {
                  if (nativeEvent.event === "end") props.onEnd();
                  if (nativeEvent.event === "restart") props.onRestart();
                }}
              >
                <IconButton
                  label="End match"
                  icon="stop"
                  color={colors.onBackground.default}
                  size={30}
                />
              </MenuView>
            )}
        </SafeAreaView>
      </View>
      <SafeAreaView edges={["bottom", "left", "right"]} style={{ flex: 1 }}>
        <View
          style={{
            height: "100%",
            width: "100%",
            flexDirection: "row",
            alignItems: "stretch",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              position: "relative",
              aspectRatio: fieldWidth / fieldHeight,
              maxWidth: "100%",
              maxHeight: "100%",
            }}
          >
            <FieldImage />
            {field}
          </View>
        </View>
      </SafeAreaView>
    </>
  );
};

function GameViewOverlay({
  overlay,
  setOverlay,
}: {
  overlay: boolean;
  setOverlay: (value: boolean) => void;
}) {
  // Remove the modal's native touch targets while it is closed. Opacity only
  // changes painting; hidden controls should not remain over the playing field.
  if (!overlay) return null;

  return (
    <Pressable
      accessible={false}
      style={{
        backgroundColor: palette["color/bg/scrim"],
        position: "absolute",
        zIndex: 50,
        width: "100%",
        height: "100%",
      }}
      onPress={() => {
        setOverlay(false);
      }}
    >
      <View
        style={{
          marginHorizontal: 40,
          marginVertical: 20,
          borderRadius: 14,
          padding: 10,
          backgroundColor: colors.background.default,
          flexGrow: 1,
          shadowColor: "#00000040",
          elevation: 4,
          shadowOpacity: 1,
          shadowOffset: {
            width: 0,
            height: 4,
          },
          shadowRadius: 4,
          flexDirection: "row",
        }}
      >
        <TouchableOpacity
          accessibilityLabel="Close Overlay"
          style={{
            position: "absolute",
            right: 16,
            top: 16,
            width: 40,
            height: 40,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 50,
            backgroundColor: colors.secondaryContainer.default,
            zIndex: 1,
          }}
          onPress={() => {
            setOverlay(false);
          }}
          activeOpacity={0.1}
        >
          <Icon name="close" color={colors.onBackground.default} size={32} />
        </TouchableOpacity>
        <OutpostOverlay setOverlay={setOverlay} />
      </View>
    </Pressable>
  );
}

function OutpostOverlay({
  setOverlay,
}: {
  setOverlay: (value: boolean) => void;
}) {
  const reportState = useReportStateStore();

  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        width: "100%",
      }}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Outtake to outpost"
        style={{
          backgroundColor: `${palette["color/zone/green"]}4d`,
          borderRadius: radii["radius/md"],
          flexGrow: 1,
          alignItems: "center",
          justifyContent: "center",
        }}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          reportState.addEvent({
            type: MatchEventType.Outtake,
            position: MatchEventPosition.Outpost,
          });
          setOverlay(false);
        }}
      >
        <Icon name="download" size={100} color={palette["color/zone/green"]} />
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Intake from outpost"
        style={{
          backgroundColor: `${palette["color/zone/amber"]}4d`,
          borderRadius: radii["radius/md"],
          flexGrow: 1,
          alignItems: "center",
          justifyContent: "center",
        }}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          reportState.addEvent({
            type: MatchEventType.Intake,
            position: MatchEventPosition.Outpost,
          });
          setOverlay(false);
        }}
      >
        <Icon name="upload" size={100} color={palette["color/zone/amber"]} />
      </TouchableOpacity>
    </View>
  );
}
