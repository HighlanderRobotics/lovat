import { surfaces, layout } from "../../lib/components/layout";
import { Link, router } from "expo-router";
import {
  ActivityIndicator,
  ScrollView,
  Switch,
  TouchableOpacity,
  View,
} from "react-native";
import BodyMedium from "../../lib/components/text/BodyMedium";
import Button from "../../lib/components/Button";
import { SafeAreaView } from "react-native-safe-area-context";
import { IconButton } from "../../lib/components/IconButton";

import {
  FieldOrientation,
  ScoringMode,
  useFieldOrientationStore,
  useScoringModeStore,
} from "../../lib/storage/userStores";
import { Picker } from "../../lib/components/Picker";
import { colors } from "../../lib/colors";
import {
  FieldImage,
  fieldHeight,
  fieldWidth,
} from "../../lib/components/FieldImage";
import Heading1Small from "../../lib/components/text/Heading1Small";
import { Suspense } from "react";
import { NavBar } from "../../lib/components/NavBar";
import { useTournamentStore } from "../../lib/storage/userStores";
import LabelSmall from "../../lib/components/text/LabelSmall";
import { useQrCodeSizeStore } from "../../lib/storage/userStores";
import { Icon } from "../../lib/components/Icon";
import { useTrainingModeStore } from "../../lib/storage/userStores";
import React from "react";
import { useUrlPrefix } from "../../lib/lovatAPI/lovatAPI";

export default function Settings() {
  return (
    <>
      <NavBar
        title="Settings"
        left={
          <IconButton
            icon="arrow_back_ios"
            label="Back"
            onPress={() => {
              router.back();
            }}
            color={colors.onBackground.default}
          />
        }
      />
      <Suspense fallback={<ActivityIndicator style={{ flex: 1 }} />}>
        <ScrollView
          style={{ flex: 1, paddingVertical: 16, paddingHorizontal: 24 }}
        >
          <SafeAreaView
            edges={["bottom", "left", "right"]}
            style={{
              flex: 1,
              gap: 16,
              flexDirection: "row",
              justifyContent: "center",
            }}
          >
            <View
              style={{
                flex: 1,
                maxWidth: layout.contentWidth,
                gap: layout.sectionGap,
              }}
            >
              <FieldOrientationEditor />
              <HubMode />
              <TournamentSelector />
              <TrainingModeSelector />
              <QRCodeSizeLink />
              <CustomAPIUrlEditor />
              <View
                style={{
                  marginTop: 8,
                  marginBottom: 32,
                }}
              >
                <Button
                  variant="secondary"
                  onPress={() => {
                    router.push("/settings/reset");
                  }}
                >
                  Reset all settings and data
                </Button>
              </View>
            </View>
          </SafeAreaView>
        </ScrollView>
      </Suspense>
    </>
  );
}

const TrainingModeSelector = () => {
  const trainingModeEnabled = useTrainingModeStore((state) => state.value);
  const setTrainingModeEnabled = useTrainingModeStore(
    (state) => state.setValue,
  );
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 8,
          ...surfaces.card,
          gap: 8,
        }}
      >
        <LabelSmall>Training mode</LabelSmall>
        <Switch
          accessibilityLabel="Training mode"
          trackColor={{
            true: colors.victoryPurple.default,
            false: colors.gray.default,
          }}
          thumbColor={colors.onBackground.default}
          value={trainingModeEnabled}
          onValueChange={() => setTrainingModeEnabled(!trainingModeEnabled)}
        />
      </View>
      <BodyMedium>
        Disables data saving and uploading for training, testing, etc.
      </BodyMedium>
    </View>
  );
};

const QRCodeSizeLink = () => {
  const qrCodeSize = useQrCodeSizeStore((state) => state.value);

  return (
    <Link href="/settings/qrcode-size" asChild>
      <TouchableOpacity
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 8,
          ...surfaces.card,
          gap: 8,
        }}
      >
        <LabelSmall>QR Code size</LabelSmall>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <BodyMedium>
            {qrCodeSize === 600
              ? "Default"
              : qrCodeSize < 600
                ? "Quicker scans"
                : "Fewer codes"}
          </BodyMedium>
          <Icon
            name="arrow_forward_ios"
            size={18}
            color={colors.body.default}
          />
        </View>
      </TouchableOpacity>
    </Link>
  );
};

const FieldOrientationEditor = () => {
  const fieldOrientation = useFieldOrientationStore((state) => state.value);
  const setFieldOrientation = useFieldOrientationStore(
    (state) => state.setValue,
  );

  return (
    <View>
      <Heading1Small>Field orientation</Heading1Small>
      <View
        style={{
          marginTop: 8,
          ...surfaces.card,
          gap: 8,
        }}
      >
        <View
          style={{
            aspectRatio: fieldWidth / fieldHeight,
          }}
        >
          <FieldImage />
        </View>
        <Picker
          options={[
            {
              label: "Auspicious",
              value: FieldOrientation.Auspicious,
            },
            {
              label: "Sinister",
              value: FieldOrientation.Sinister,
            },
          ]}
          selected={fieldOrientation}
          onChange={setFieldOrientation}
        />
      </View>
    </View>
  );
};

const HubMode = () => {
  const scoringMode = useScoringModeStore((state) => state.value);
  const setScoringMode = useScoringModeStore((state) => state.setValue);
  return (
    <View>
      <Heading1Small>Scoring mode</Heading1Small>
      <View
        style={{
          marginTop: 8,
          ...surfaces.card,
          gap: 8,
        }}
      >
        <Picker
          options={[
            {
              label: "Rate",
              value: ScoringMode.Rate,
            },
            {
              label: "Count",
              value: ScoringMode.Count,
            },
          ]}
          selected={scoringMode}
          onChange={(value) => setScoringMode(value)}
        />
      </View>
    </View>
  );
};

const TournamentSelector = () => {
  const tournament = useTournamentStore((state) => state.value);

  return (
    <View>
      <Heading1Small>Tournament</Heading1Small>
      <View
        style={{
          marginTop: 8,
          ...surfaces.card,
          gap: 8,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
          }}
        >
          <View
            style={{
              padding: 0,
              flex: 1,
              minWidth: 160,
            }}
          >
            <BodyMedium numberOfLines={1}>
              {tournament
                ? `${tournament.date.split("-")[0]} ${tournament.name}`
                : "No tournament selected"}
            </BodyMedium>
          </View>
          <Button
            onPress={() => {
              router.push("/settings/tournament");
            }}
          >
            {tournament ? "Change" : "Select a tournament"}
          </Button>
        </View>
      </View>
    </View>
  );
};

const CustomAPIUrlEditor = () => {
  const prefixIsCustom = useUrlPrefix((state) => state.getIsCustom());
  const setUrlPrefix = useUrlPrefix((state) => state.setUrlPrefix);

  if (!prefixIsCustom) {
    return null;
  }

  return (
    <View>
      <Heading1Small>Custom API URL</Heading1Small>
      <View
        style={{
          marginTop: 8,
          ...surfaces.card,
          gap: 8,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
          }}
        >
          <View
            style={{
              padding: 0,
              flex: 1,
              minWidth: 160,
            }}
          >
            <BodyMedium numberOfLines={1}>
              {useUrlPrefix.getState().getUrlPrefix()}
            </BodyMedium>
          </View>
          <Button onPress={() => setUrlPrefix(null)}>Reset</Button>
        </View>
      </View>
    </View>
  );
};
