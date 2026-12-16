import { MagnoliaProvider } from "@highlanderrobotics/magnolia-react-native/v2";
import { Roboto_400Regular, Roboto_500Medium } from "@expo-google-fonts/roboto";
import { TrainingConnection } from "../lib/training/TrainingConnection";
import { SplashScreen, Stack } from "expo-router";
import { Image, NativeModules, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { colors } from "../lib/colors";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { useEffect, useState } from "react";
import { useFonts } from "expo-font";
import { getServiceLoader, useTournamentsStore } from "../lib/services";

import TimeAgo from "javascript-time-ago";
import en from "javascript-time-ago/locale/en.json";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  useFieldOrientationStore,
  useOnboardingCompleteStore,
  useQrCodeSizeStore,
  useScouterStore,
  useStartMatchEnabledStore,
  useTeamStore,
  useTournamentStore,
  useTrainingModeStore,
  startupStores,
} from "../lib/storage/userStores";
import { waitForStoreHydration } from "../lib/storage/zustandStorage";
import { migrateLegacyStartup } from "../lib/collection/legacyStartup";

const { UIManager } = NativeModules;

if (UIManager?.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

TimeAgo.addDefaultLocale(en);

SplashScreen.preventAutoHideAsync();

// This record does not actually have a type of any, it is using any because when it uses any other type, typescript complains because it treats the functions to have an argument of never
/* eslint-disable-next-line */
const storageMigratorsByLegacyKey: Record<string, (value: any) => void> = {
  "onboarding-complete": useOnboardingCompleteStore.getState().setValue,
  "team-number": useTeamStore.getState().setNumber,
  "team-code": useTeamStore.getState().setCode,
  scouter: useScouterStore.getState().setValue,
  tournament: (value: string) => {
    // Never request tournaments here: the service loader validates the scouter.
    const tournament = useTournamentsStore
      .getState()
      .data?.find((item) => item.key === value);
    if (!useScouterStore.getState().value || !tournament) return false;
    useTournamentStore.getState().setValue(tournament);
    return true;
  },
  trainingMode: useTrainingModeStore.getState().setValue,
  qrCodeSize: useQrCodeSizeStore.getState().setValue,
  fieldOrientation: useFieldOrientationStore.getState().setValue,
} as const;

export default function Layout() {
  const [startupReady, setStartupReady] = useState(false);
  const loadServices = getServiceLoader();

  const setStartMatchEnabled = useStartMatchEnabledStore(
    (state) => state.setValue,
  );

  useEffect(() => {
    const timeout = setTimeout(() => {
      setStartMatchEnabled(true);
    }, 2000);

    return () => {
      clearTimeout(timeout);
    };
  });

  const [fontsLoaded, fontError] = useFonts({
    Roboto_400Regular,
    Roboto_500Medium,
  });

  useEffect(() => {
    let active = true;
    let interval: ReturnType<typeof setInterval> | undefined;
    (async () => {
      await Promise.all(startupStores.map(waitForStoreHydration));
      const errors = await migrateLegacyStartup(
        AsyncStorage,
        storageMigratorsByLegacyKey,
      );
      errors.forEach((error) =>
        console.error("Legacy startup migration failed", error),
      );
      if (!active) return;
      setStartupReady(true);
      await loadServices();
      if (!active) return;
      interval = setInterval(loadServices, 2 * 60 * 1000);
    })().catch((error) => {
      console.error("Collection startup failed", error);
      if (active) setStartupReady(true);
    });
    return () => {
      active = false;
      if (interval) clearInterval(interval);
    };
  }, []);

  if (!startupReady || (!fontsLoaded && !fontError)) {
    return (
      <View
        accessible
        accessibilityLabel="Loading Collection"
        accessibilityRole="progressbar"
        onLayout={SplashScreen.hide}
        style={styles.loadingScreen}
      >
        <Image
          defaultSource={require("../assets/splash.png")}
          source={require("../assets/startup-binoculars.gif")}
          style={styles.loadingLogo}
          resizeMode="contain"
        />
      </View>
    );
  }

  return (
    <MagnoliaProvider
      mode="dark"
      density="comfortable"
      fontFamily="Roboto_400Regular"
    >
      <KeyboardProvider>
        <TrainingConnection />
        <GestureHandlerRootView
          onLayout={SplashScreen.hide}
          style={{ backgroundColor: colors.background.default, flex: 1 }}
        >
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: {
                backgroundColor: colors.background.default,
              },
            }}
          />
        </GestureHandlerRootView>
      </KeyboardProvider>
    </MagnoliaProvider>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#262626",
  },
  loadingLogo: {
    width: 200,
    height: 150,
  },
});
