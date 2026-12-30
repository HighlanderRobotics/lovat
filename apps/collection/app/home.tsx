import {
  View,
  ScrollView,
  ActivityIndicator,
  Platform,
  Pressable,
  Keyboard,
} from "react-native";
import TitleMedium from "../lib/components/text/TitleMedium";
import TextField from "../lib/components/TextField";
import LabelSmall from "../lib/components/text/LabelSmall";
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
import { Picker } from "../lib/components/Picker";
import {
  MatchIdentity,
  MatchIdentityLocalizationFormat,
  MatchType,
  localizeMatchIdentity,
  matchTypes,
} from "../lib/models/match";
import { AllianceColor, allianceColors } from "../lib/models/AllianceColor";
import { ScoutReportMeta } from "../lib/models/ScoutReportMeta";
import { Stack, router, useFocusEffect } from "expo-router";
import "react-native-get-random-values";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ScouterScheduleMatch,
  getVerionsColor,
} from "../lib/lovatAPI/getScouterSchedule";
import { Picker as NativePicker } from "@react-native-picker/picker";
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
import {
  createGenericPersistantStore,
  waitForStoreHydration,
} from "../lib/storage/zustandStorage";
import { checkMatchExists } from "../lib/lovatAPI/checkMatchExists";
import { scheduledTeamsForAlliance } from "../lib/collection/scheduledTeams";
import { resolveStartupRoute } from "../lib/collection/startup";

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
            <View style={{ alignItems: "stretch", flex: 1, maxWidth: 520 }}>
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
              <View style={{ gap: 8, paddingTop: 16 }}>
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
                  disabled={checkingMatch}
                  onPress={() => router.push("/forms")}
                >
                  Custom forms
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
  const tournaments = useTournamentsStore((state) => state.data);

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
    console.log({ history });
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
    console.log("Setting match", nextMatch?.matchIdentity.matchNumber);
    setSelectedMatch(nextMatch);
  }, [matchesWithScouter, nextMatch]);

  const tournament = useMemo(() => {
    if (!selectedMatch || !tournaments) return null;

    return tournaments.find(
      (t) => t.key === selectedMatch.matchIdentity.tournamentKey,
    );
  }, [selectedMatch, tournaments]);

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

  if (!scouter || !tournaments) return null;

  const selectedScouterMatch = selectedMatch?.scouters[scouter.uuid];

  return (
    <View style={{ alignItems: "center", justifyContent: "center", flex: 1 }}>
      {tournament && (
        <Heading1Small
          color={colors.body.default}
          style={{ textAlign: "center" }}
        >
          {tournament.date.split("-")[0]} {tournament.name}
        </Heading1Small>
      )}

      {selectedMatch && selectedScouterMatch && (
        <TitleMedium style={{ textAlign: "center" }}>
          Scouting {selectedScouterMatch.teamNumber}
        </TitleMedium>
      )}

      <View
        style={{
          height: 200,
          width: "100%",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        {matchesWithScouter.length >= 1 && selectedMatch != null ? (
          <NativePicker
            style={{
              width: "100%",
              height: "100%",
              backgroundColor: "transparent",
            }}
            selectedValue={
              selectedMatch && matchKeyOf(selectedMatch.matchIdentity)
            }
            key={
              Platform.OS === "ios"
                ? selectedMatch && matchKeyOf(selectedMatch.matchIdentity)
                : undefined
            }
            onValueChange={(val: string) => {
              const match = matchesWithScouter.find(
                (match) => matchKeyOf(match.matchIdentity) === val,
              );
              setSelectedMatch(match ?? null);
            }}
            itemStyle={{ color: colors.onBackground.default }}
          >
            {matchesWithScouter.map((match) => (
              <NativePicker.Item
                key={matchKeyOf(match.matchIdentity)}
                label={localizeMatchIdentity(
                  match.matchIdentity,
                  MatchIdentityLocalizationFormat.Long,
                )}
                value={matchKeyOf(match.matchIdentity)}
                color={colors.onBackground.default}
              />
            ))}
          </NativePicker>
        ) : (
          <View style={{ width: 250, alignItems: "center" }}>
            <Heading1Small style={{ textAlign: "center" }}>
              No matches found
            </Heading1Small>
            <BodyMedium style={{ textAlign: "center" }}>
              You haven&apos;t been assigned a scouter schedule by a scouting
              lead. Tap below to enter a match&apos;s details manually.
            </BodyMedium>
          </View>
        )}
      </View>
    </View>
  );
};

type ManualMatchSelectionProps = {
  onChanged: (meta: ScoutReportMeta | null) => void;
};

const useAllianceColorChoice = createGenericPersistantStore<AllianceColor>(
  "allianceColorChoice",
  AllianceColor.Red,
);

const ManualMatchSelection = (props: ManualMatchSelectionProps) => {
  const [matchType, setMatchType] = useState(MatchType.Qualifier);
  const [matchNumber, setMatchNumber] = useState("");
  const [teamNumber, setTeamNumber] = useState("");
  const { value: allianceColor, setValue: setAllianceColor } =
    useAllianceColorChoice();
  const tournament = useTournamentStore((state) => state.value);
  const scouter = useScouterStore((state) => state.value);
  const schedule = useMatchScheduleStore((state) => state.data);
  const scheduledMatch =
    schedule?.tournamentKey === tournament?.key
      ? schedule?.matches.find(
          (match) =>
            match.matchNumber === Number(matchNumber) &&
            match.matchType ===
              matchTypes.find((type) => type.type === matchType)?.num,
        )
      : undefined;

  /**
   * Teams the match schedule lists for the selected alliance. The schedule is
   * persisted on the device, so this keeps working offline; when there is no
   * cached schedule or alliance data the team field falls back to text entry.
   */
  const scheduledAllianceTeams = useMemo(() => {
    const scheduledAlliance =
      allianceColor === AllianceColor.Red ? "red" : "blue";

    return scheduledTeamsForAlliance(
      scheduledMatch?.teams,
      scheduledAlliance,
    ).map((teamNumber) => teamNumber.toString());
  }, [scheduledMatch, allianceColor]);

  // Only keep a team number that belongs to the selected alliance. Clearing
  // instead of defaulting to the first team makes the scout confirm the robot,
  // which matters offline where the server cannot reject a mismatched team.
  const selectedTeamNumber =
    scheduledAllianceTeams.length > 0 &&
    !scheduledAllianceTeams.includes(teamNumber)
      ? ""
      : teamNumber;

  useEffect(() => {
    const parsedTeamNumber = Number(selectedTeamNumber);
    const parsedMatchNumber = Number(matchNumber);

    if (!Number.isSafeInteger(parsedTeamNumber) || parsedTeamNumber <= 0) {
      props.onChanged(null);
      return;
    }

    if (!Number.isSafeInteger(parsedMatchNumber) || parsedMatchNumber <= 0) {
      props.onChanged(null);
      return;
    }

    if (!tournament) {
      props.onChanged(null);
      return;
    }

    if (!scouter) {
      props.onChanged(null);
      return;
    }

    props.onChanged({
      scouterUUID: scouter.uuid,
      allianceColor,
      teamNumber: parsedTeamNumber,
      matchIdentity: {
        matchNumber: parsedMatchNumber,
        matchType,
        tournamentKey: tournament.key,
      },
    });
  }, [
    matchType,
    matchNumber,
    selectedTeamNumber,
    allianceColor,
    tournament,
    scouter,
  ]);

  return (
    <ScrollView style={{ flex: 1, paddingTop: 14 }}>
      {tournament ? (
        <Heading1Small>
          {tournament.date.split("-")[0]} {tournament.name}
        </Heading1Small>
      ) : (
        <Heading1Small>--</Heading1Small>
      )}
      <View style={{ height: 8 }} />
      <TextField
        placeholder="Match number"
        value={matchNumber}
        onChangeText={(text) => setMatchNumber(text)}
        keyboardType="number-pad"
      />
      <View style={{ height: 16 }} />

      <Picker
        options={matchTypes.map((type) => ({
          label: type.localizedDescription,
          value: type.type,
        }))}
        selected={matchType}
        onChange={(val) => setMatchType(val)}
      />

      <View style={{ height: 16 }} />
      <LabelSmall>Alliance</LabelSmall>
      <View style={{ height: 8 }} />
      <Picker
        options={allianceColors.map((color) => ({
          label: color.localizedDescription,
          value: color.color,
        }))}
        selected={allianceColor}
        onChange={(val) => setAllianceColor(val)}
      />

      <View style={{ height: 16 }} />
      {scheduledAllianceTeams.length > 0 && (
        <>
          <LabelSmall>Team number</LabelSmall>
          <View style={{ height: 8 }} />
        </>
      )}
      {scheduledAllianceTeams.length > 0 ? (
        <Picker
          options={scheduledAllianceTeams.map((number) => ({
            label: number,
            value: number,
          }))}
          selected={selectedTeamNumber}
          onChange={(val) => setTeamNumber(val)}
        />
      ) : (
        <TextField
          label="Team number"
          placeholder="8033"
          value={teamNumber}
          onChangeText={(text) => setTeamNumber(text)}
          keyboardType="number-pad"
        />
      )}
      {scheduledMatch && scheduledAllianceTeams.length === 0 && (
        <BodyMedium style={{ marginTop: 8 }}>
          Match teams:{" "}
          {scheduledMatch.teams
            .map((team) =>
              team.alliance
                ? `${team.number} (${team.alliance})`
                : team.number.toString(),
            )
            .join(", ")}
        </BodyMedium>
      )}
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
