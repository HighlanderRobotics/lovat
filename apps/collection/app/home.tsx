import {
  View,
  ScrollView,
  ActivityIndicator,
  Pressable,
  Keyboard,
} from "react-native";
import TitleMedium from "../lib/components/text/TitleMedium";
import Button from "../lib/components/Button";
import Heading1Small from "../lib/components/text/Heading1Small";

import { LinearGradient } from "expo-linear-gradient";
import { colors, palette } from "../lib/colors";
import BodyMedium from "../lib/components/text/BodyMedium";
import { IconButton } from "../lib/components/IconButton";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  getServiceLoader,
  useServiceErrorStore,
  useServicesLoadingStore,
  useTeamScoutersStore,
  useMatchScheduleStore,
} from "../lib/services";
import {
  startupStores,
  useOnboardingCompleteStore,
  useScouterStore,
  useTeamStore,
  useTournamentStore,
} from "../lib/storage/userStores";
import {
  MatchIdentity,
  MatchIdentityLocalizationFormat,
  MatchType,
  localizeMatchIdentity,
  matchTypes,
} from "../lib/models/match";
import { ScoutReportMeta } from "../lib/models/ScoutReportMeta";
import { Stack, router, useFocusEffect } from "expo-router";
import "react-native-get-random-values";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ScouterScheduleMatch,
  getVerionsColor,
} from "../lib/lovatAPI/getScouterSchedule";
import { useHistoryStore } from "../lib/storage/historyStore";
import { useStartMatchEnabledStore } from "../lib/storage/userStores";
import React from "react";
import { useReportStateStore } from "../lib/collection/reportStateStore";
import { useScouterScheduleStore, useTournamentsStore } from "../lib/services";
import TimeAgo from "../lib/components/TimeAgo";
import {
  MatchSelectionMode,
  useMatchSelectionModeStore,
} from "../lib/storage/userStores";
import { waitForStoreHydration } from "../lib/storage/zustandStorage";
import { checkMatchExists } from "../lib/lovatAPI/checkMatchExists";
import { resolveStartupRoute } from "../lib/collection/startup";
import { CollectionModePicker } from "../lib/collection/ui/CollectionModePicker";
import { SchedulePicker } from "../lib/collection/ui/SchedulePicker";
import { ManualTargetSelection } from "../lib/collection/ui/ManualTargetSelection";
import type { SelectionDetails } from "../lib/collection/selectionDetails";
import { useFormCatalog } from "../lib/forms/useFormCatalog";

export default function Home() {
  const { value: matchSelectionMode, setValue: setMatchSelectionMode } =
    useMatchSelectionModeStore();
  const toggleMatchSelectionMode = () =>
    setMatchSelectionMode(
      matchSelectionMode === MatchSelectionMode.Automatic
        ? MatchSelectionMode.Manual
        : MatchSelectionMode.Automatic,
    );
  const [meta, setMeta] = useState<ScoutReportMeta | null>(null);
  const [checkingMatch, setCheckingMatch] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const checkingMatchRef = useRef(false);
  const selectionVersion = useRef(0);
  const onMetaChanged = useCallback((value: ScoutReportMeta | null) => {
    selectionVersion.current++;
    setMeta(value);
  }, []);
  const reportState = useReportStateStore();
  const onboardingComplete = useOnboardingCompleteStore((state) => state.value);
  const teamCode = useTeamStore((state) => state.code);
  const scouter = useScouterStore((state) => state.value);
  const tournament = useTournamentStore((state) => state.value);

  useEffect(() => {
    let cancelled = false;

    Promise.all(startupStores.map(waitForStoreHydration)).then(() => {
      if (!cancelled) {
        setHydrated(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }

    const route = resolveStartupRoute({
      onboardingComplete,
      teamCode,
      scouter,
      tournament,
    });
    if (route !== "/home") router.replace(route);
  }, [hydrated, onboardingComplete, teamCode, scouter, tournament]);

  const startMatchEnabled = useStartMatchEnabledStore((state) => state.value);
  const loadServices = getServiceLoader();
  const {
    forms,
    loading: formsLoading,
    refresh: refreshForms,
  } = useFormCatalog(hydrated);

  useFocusEffect(
    useCallback(() => {
      loadServices();
      return () => {
        selectionVersion.current++;
      };
    }, []),
  );

  useEffect(() => {
    if (!reportState.meta) return;

    router.replace("/game");
  }, [reportState.meta]);

  return (
    <>
      <Stack.Screen
        options={{
          animation: "fade",
        }}
      />
      <ScheduleColorGradient />

      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flex: 1, paddingVertical: 16, paddingHorizontal: 24 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <IconButton
              label="history"
              icon="history"
              color={colors.onBackground.default}
              onPress={() => router.push("/history")}
            />

            <ServiceStatus />

            <IconButton
              label="settings"
              icon="settings"
              color={colors.onBackground.default}
              onPress={() => router.push("/settings")}
            />
          </View>

          <View
            style={{ flex: 1, flexDirection: "row", justifyContent: "center" }}
          >
            <View
              style={{
                alignItems: "stretch",
                flex: 1,
                maxWidth: 520,
                gap: 16,
                paddingTop: 16,
              }}
            >
              <CollectionModePicker
                forms={forms}
                loading={formsLoading}
                onOpen={refreshForms}
                disabled={checkingMatch}
                onChange={(form) => {
                  if (form)
                    router.push({
                      pathname: "/forms",
                      params: { formId: form.id },
                    });
                }}
                onManageForms={() => router.push("/forms")}
              />
              <View
                // Checking changes pointerEvents as Home is replaced. Keep the
                // native parent stable so Fabric cannot flatten/reparent its
                // children during Android's outgoing screen transition.
                collapsable={false}
                style={{ flex: 1 }}
                pointerEvents={checkingMatch ? "none" : "auto"}
              >
                <MatchSelection
                  matchSelectionMode={matchSelectionMode}
                  onMetaChanged={onMetaChanged}
                />
              </View>
              <View style={{ gap: 8 }}>
                <Button
                  variant="primary"
                  disabled={!meta || !startMatchEnabled || checkingMatch}
                  loadingChildren="Checking match…"
                  onPress={async () => {
                    if (!meta || checkingMatchRef.current) return;
                    checkingMatchRef.current = true;
                    Keyboard.dismiss();
                    setCheckingMatch(true);
                    const version = selectionVersion.current;
                    try {
                      const result = await checkMatchExists(meta);
                      // Ignore a response if the user changed details or left Home.
                      if (version !== selectionVersion.current) return;
                      if (result.status === "missing") {
                        throw new Error(
                          "This match does not exist, or this team is not in it. Check the match type, number, and team.",
                        );
                      }
                      reportState.scoutMatch({
                        ...meta,
                        allianceColor:
                          result.status === "exists"
                            ? result.allianceColor
                            : meta.allianceColor,
                      });
                    } finally {
                      checkingMatchRef.current = false;
                      setCheckingMatch(false);
                    }
                  }}
                >
                  Scout this match
                </Button>
                <Button
                  variant="primary"
                  filled={false}
                  disabled={checkingMatch}
                  onPress={onSwitchMatchSelectionMode}
                >
                  {matchSelectionMode === MatchSelectionMode.Automatic
                    ? "Enter details manually"
                    : "Use scouter schedule"}
                </Button>
              </View>
            </View>
          </View>
        </View>
      </SafeAreaView>
    </>
  );

  function onSwitchMatchSelectionMode() {
    onMetaChanged(null);
    toggleMatchSelectionMode();
  }
}

type MatchSelectionProps = {
  matchSelectionMode: MatchSelectionMode;
  onMetaChanged: (meta: ScoutReportMeta | null) => void;
};

const MatchSelection = ({
  matchSelectionMode,
  onMetaChanged,
}: MatchSelectionProps) => {
  const scouterSchedule = useScouterScheduleStore((state) => state.data);

  const tournament = useTournamentStore((state) => state.value);

  const scouterScheduleForTournament =
    (scouterSchedule?.data.length ?? 0) > 0 &&
    scouterSchedule?.data[0].matchIdentity.tournamentKey === tournament?.key
      ? scouterSchedule
      : null;
  switch (matchSelectionMode) {
    case MatchSelectionMode.Automatic:
      return (
        <Suspense fallback={<ActivityIndicator style={{ flex: 1 }} />}>
          <AutomaticMatchSelection
            onChanged={onMetaChanged}
            key={scouterScheduleForTournament?.hash}
          />
        </Suspense>
      );
    case MatchSelectionMode.Manual:
      return <ManualMatchSelection onChanged={onMetaChanged} />;
  }
};

const AutomaticMatchSelection = ({
  onChanged,
}: {
  onChanged: (meta: ScoutReportMeta | null) => void;
}) => {
  const history = useHistoryStore((state) => state.history);

  const scouterSchedule = useScouterScheduleStore((state) => state.data);
  const scouter = useScouterStore((state) => state.value);

  const selectedTournament = useTournamentStore((state) => state.value);
  const scouterScheduleForTournament =
    (scouterSchedule?.data.length ?? 0) > 0 &&
    scouterSchedule?.data[0].matchIdentity.tournamentKey ===
      selectedTournament?.key
      ? scouterSchedule
      : null;

  const matchesWithScouter = useMemo(() => {
    if (!scouterScheduleForTournament || !scouter) return [];

    return scouterScheduleForTournament.data.filter(
      (match) => scouter?.uuid in match.scouters,
    );
  }, [scouterScheduleForTournament, scouter]);

  const nextMatch = useMemo(() => {
    if (!history || history.length === 0) return matchesWithScouter[0] ?? null;
    if (!scouterScheduleForTournament) return null;

    const matches = scouterScheduleForTournament.data.filter(
      (match) => scouter && scouter?.uuid in match.scouters,
    );
    const matchesWithHistory = matches.filter((match) =>
      history.some(
        (report) =>
          report.meta.matchIdentity.matchNumber ===
            match.matchIdentity.matchNumber &&
          report.meta.matchIdentity.matchType ===
            match.matchIdentity.matchType &&
          report.meta.matchIdentity.tournamentKey ===
            match.matchIdentity.tournamentKey,
      ),
    );
    matchesWithHistory.sort((a, b) => {
      // Put qual matches first and elim matches last
      if (
        a.matchIdentity.matchType === MatchType.Qualifier &&
        b.matchIdentity.matchType !== MatchType.Qualifier
      )
        return -1;
      if (
        a.matchIdentity.matchType !== MatchType.Qualifier &&
        b.matchIdentity.matchType === MatchType.Qualifier
      )
        return 1;

      // Put lower match numbers first
      if (a.matchIdentity.matchNumber < b.matchIdentity.matchNumber) return -1;
      if (a.matchIdentity.matchNumber > b.matchIdentity.matchNumber) return 1;

      return 0;
    });

    if (matchesWithHistory.length === 0) return matchesWithScouter[0];

    const latestMatch = matchesWithHistory[matchesWithHistory.length - 1];
    // Return match after latest match (lowest match number and match type still after latest match)
    matches.sort((a, b) => {
      // Put qual matches first and elim matches last
      if (
        a.matchIdentity.matchType === MatchType.Qualifier &&
        b.matchIdentity.matchType !== MatchType.Qualifier
      )
        return -1;
      if (
        a.matchIdentity.matchType !== MatchType.Qualifier &&
        b.matchIdentity.matchType === MatchType.Qualifier
      )
        return 1;

      // Put lower match numbers first
      if (a.matchIdentity.matchNumber < b.matchIdentity.matchNumber) return -1;
      if (a.matchIdentity.matchNumber > b.matchIdentity.matchNumber) return 1;

      return 0;
    });

    const latestMatchOrdinalNumber = matches.findIndex(
      (match) =>
        JSON.stringify(match.matchIdentity) ===
        JSON.stringify(latestMatch.matchIdentity),
    );

    return matches[latestMatchOrdinalNumber + 1] ?? matchesWithScouter[0];
  }, [scouterScheduleForTournament, scouter, history]);

  const matchKeyOf = (match: MatchIdentity) =>
    `${match.tournamentKey}_${matchTypes
      .find((t) => t.type === match.matchType)
      ?.shortName.toLowerCase()}${match.matchNumber}`;

  const [selectedMatch, setSelectedMatch] =
    useState<ScouterScheduleMatch | null>(null);

  useEffect(() => {
    if (!nextMatch || selectedMatch) return;
    setSelectedMatch(nextMatch);
  }, [matchesWithScouter, nextMatch]);

  useEffect(() => {
    const selectedScouterMatch = scouter
      ? selectedMatch?.scouters[scouter.uuid]
      : undefined;

    if (!selectedMatch || !scouter || !selectedScouterMatch) {
      onChanged(null);
      return;
    }

    onChanged({
      scouterUUID: scouter.uuid,
      allianceColor: selectedScouterMatch.allianceColor,
      teamNumber: selectedScouterMatch.teamNumber,
      matchIdentity: selectedMatch.matchIdentity,
    });
  }, [selectedMatch, scouter]);

  useEffect(() => {
    if (matchesWithScouter.length === 0) {
      onChanged(null);
    }
  }, [matchesWithScouter]);

  if (!scouter) return null;

  const selectedScouterMatch = selectedMatch?.scouters[scouter.uuid];

  return (
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        gap: 16,
        paddingVertical: 12,
      }}
    >
      {selectedTournament && (
        <Heading1Small
          color={colors.body.default}
          style={{ textAlign: "center" }}
        >
          {selectedTournament.date.split("-")[0]} {selectedTournament.name}
        </Heading1Small>
      )}
      {selectedScouterMatch && (
        <TitleMedium style={{ textAlign: "center" }}>
          Scouting{" "}
          {selectedScouterMatch.displayNumber ??
            selectedScouterMatch.teamNumber}
        </TitleMedium>
      )}
      <SchedulePicker
        label="Match"
        options={matchesWithScouter.map((match) => ({
          value: matchKeyOf(match.matchIdentity),
          label: localizeMatchIdentity(
            match.matchIdentity,
            MatchIdentityLocalizationFormat.Long,
          ),
          description:
            "Team " +
            (match.scouters[scouter.uuid].displayNumber ??
              match.scouters[scouter.uuid].teamNumber),
        }))}
        selected={selectedMatch ? matchKeyOf(selectedMatch.matchIdentity) : ""}
        onChange={(key) =>
          setSelectedMatch(
            matchesWithScouter.find(
              (m) => matchKeyOf(m.matchIdentity) === key,
            ) ?? null,
          )
        }
        emptyTitle="No matches found"
        emptyDescription="No schedule has been assigned. Enter details manually to scout a match."
      />
    </ScrollView>
  );
};

const ManualMatchSelection = ({
  onChanged,
}: {
  onChanged: (meta: ScoutReportMeta | null) => void;
}) => {
  const tournament = useTournamentStore((state) => state.value);
  const scouter = useScouterStore((state) => state.value);
  const change = useCallback(
    (details: SelectionDetails | null) => {
      if (
        !details?.matchIdentity ||
        !details.teamNumber ||
        !details.allianceColor ||
        !scouter
      ) {
        onChanged(null);
        return;
      }
      onChanged({
        scouterUUID: scouter.uuid,
        teamNumber: details.teamNumber,
        matchIdentity: details.matchIdentity,
        allianceColor: details.allianceColor,
      });
    },
    [scouter, onChanged],
  );
  return (
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingVertical: 12, gap: 16 }}
    >
      <Heading1Small
        style={{ textAlign: "center" }}
        color={colors.body.default}
      >
        {tournament
          ? tournament.date.split("-")[0] + " " + tournament.name
          : "--"}
      </Heading1Small>
      <ManualTargetSelection kind="lovat" onChanged={change} />
    </ScrollView>
  );
};

const ScheduleColorGradient = () => {
  const scouterSchedule = useScouterScheduleStore((state) => state.data);
  const tournament = useTournamentStore((state) => state.value);

  const scouterScheduleForTournament =
    (scouterSchedule?.data.length ?? 0) > 0 &&
    scouterSchedule?.data[0].matchIdentity.tournamentKey === tournament?.key
      ? scouterSchedule
      : null;

  const [color, setColor] = useState("transparent");

  useEffect(() => {
    if (scouterScheduleForTournament?.hash) {
      setColor(getVerionsColor(scouterScheduleForTournament?.hash, 30, 30));
    } else {
      setColor("transparent");
    }
  }, [scouterScheduleForTournament]);

  return (
    <LinearGradient
      colors={[color, "transparent"]}
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 0,
        height: 400,
      }}
    />
  );
};

enum ServicesStatus {
  Connected,
  Cached,
  Unavailable,
}

const ServiceStatus = () => {
  const servicesLoading = useServicesLoadingStore((state) => state.value);

  const loadServices = getServiceLoader();

  const servicesCached = [
    useTeamScoutersStore.getState(),
    useScouterScheduleStore.getState(),
    useTournamentsStore.getState(),
    useMatchScheduleStore.getState(),
  ];

  const serviceCacheTimes = servicesCached.map((item) => item.timestamp);

  const serviceError = useServiceErrorStore((state) => state.value);

  let status = ServicesStatus.Connected;

  if (serviceError) {
    status = ServicesStatus.Cached;
  }

  if (!servicesCached.some((item) => item !== null)) {
    status = ServicesStatus.Unavailable;
  }

  return (
    <Pressable
      onPress={loadServices}
      style={{
        alignItems: "center",
        flexDirection: "row",
        backgroundColor: colors.secondaryContainer.default,
        paddingRight: 14,
        paddingLeft: servicesLoading ? 8 : 14,
        paddingVertical: 6,
        borderRadius: 50,
        borderColor: palette["color/border/subtle"],
        borderWidth: 1,
        overflow: "hidden",
      }}
    >
      {servicesLoading ? (
        <ActivityIndicator />
      ) : (
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: {
              [ServicesStatus.Connected]: palette["color/fg/success"],
              [ServicesStatus.Cached]: palette["color/fg/warning"],
              [ServicesStatus.Unavailable]: colors.danger.default,
            }[status],
          }}
        />
      )}
      <View style={{ width: servicesLoading ? 2 : 9 }} />
      {status === ServicesStatus.Connected && (
        <BodyMedium>Connected</BodyMedium>
      )}

      {status === ServicesStatus.Cached && (
        <BodyMedium>
          Updated{" "}
          <TimeAgo
            date={
              serviceCacheTimes.reduce((acc, curr) => {
                if (curr && curr < acc!) {
                  return curr;
                } else {
                  return acc;
                }
              }, Date.now()) ?? 0
            }
          />
        </BodyMedium>
      )}

      {status === ServicesStatus.Unavailable && (
        <BodyMedium color={colors.danger.default}>Unavailable</BodyMedium>
      )}
    </Pressable>
  );
};
