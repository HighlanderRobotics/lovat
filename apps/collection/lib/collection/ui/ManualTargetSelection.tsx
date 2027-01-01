import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { Picker } from "../../components/Picker";
import TextField from "../../components/TextField";
import LabelSmall from "../../components/text/LabelSmall";
import BodyMedium from "../../components/text/BodyMedium";
import { AllianceColor, allianceColors } from "../../models/AllianceColor";
import { MatchType, matchTypes } from "../../models/match";
import { useMatchScheduleStore } from "../../services";
import { useTournamentStore } from "../../storage/userStores";
import { createGenericPersistantStore } from "../../storage/zustandStorage";
import { scheduledTeamsForAlliance } from "../scheduledTeams";
import {
  positiveNumber,
  type SelectionDetails,
  type SelectionKind,
} from "../selectionDetails";

const useAllianceColorChoice = createGenericPersistantStore<AllianceColor>(
  "allianceColorChoice",
  AllianceColor.Red,
);

/** Identical manual match/robot controls for standard and custom scouting. */
export function ManualTargetSelection({
  kind,
  onChanged,
}: {
  kind: SelectionKind;
  onChanged: (details: SelectionDetails | null) => void;
}) {
  const [matchType, setMatchType] = useState(MatchType.Qualifier);
  const [matchNumber, setMatchNumber] = useState("");
  const [teamNumber, setTeamNumber] = useState("");
  const { value: allianceColor, setValue: setAllianceColor } =
    useAllianceColorChoice();
  const tournament = useTournamentStore((state) => state.value);
  const schedule = useMatchScheduleStore((state) => state.data);
  const parsedMatch = positiveNumber(matchNumber);
  const hasMatch = kind !== "team";
  const hasTeam = kind !== "alliance";
  const scheduledMatch =
    hasMatch && schedule?.tournamentKey === tournament?.key
      ? schedule?.matches.find(
          (match) =>
            match.matchNumber === parsedMatch &&
            match.matchType ===
              matchTypes.find((type) => type.type === matchType)?.num,
        )
      : undefined;
  const scheduledAllianceTeams = useMemo(
    () =>
      scheduledTeamsForAlliance(
        scheduledMatch?.teams,
        allianceColor === AllianceColor.Red ? "red" : "blue",
      ).map(String),
    [scheduledMatch, allianceColor],
  );

  // Never silently select a different robot after the alliance changes.
  const validTeamNumber =
    scheduledAllianceTeams.length > 0 &&
    !scheduledAllianceTeams.includes(teamNumber)
      ? ""
      : teamNumber;

  useEffect(() => {
    if (validTeamNumber !== teamNumber) setTeamNumber("");
  }, [teamNumber, validTeamNumber]);

  useEffect(() => {
    const parsedTeam = positiveNumber(validTeamNumber);
    if (!tournament || (hasMatch && !parsedMatch) || (hasTeam && !parsedTeam)) {
      onChanged(null);
      return;
    }
    onChanged({
      ...(hasTeam ? { teamNumber: parsedTeam } : {}),
      ...(hasMatch && parsedMatch
        ? {
            allianceColor,
            matchIdentity: {
              tournamentKey: tournament.key,
              matchType,
              matchNumber: parsedMatch,
            },
          }
        : {}),
    });
  }, [
    kind,
    hasMatch,
    hasTeam,
    parsedMatch,
    validTeamNumber,
    matchType,
    allianceColor,
    tournament,
    onChanged,
  ]);

  return (
    <View style={{ gap: 16 }}>
      {hasMatch && (
        <>
          <TextField
            label="Match number"
            placeholder="Match number"
            value={matchNumber}
            onChangeText={setMatchNumber}
            keyboardType="number-pad"
          />
          <Picker
            options={matchTypes
              .filter(
                (type) => kind === "lovat" || type.type !== MatchType.Practice,
              )
              .map((type) => ({
                label: type.localizedDescription,
                value: type.type,
              }))}
            selected={matchType}
            onChange={setMatchType}
          />
          <View style={{ gap: 8 }}>
            <LabelSmall>Alliance</LabelSmall>
            <Picker
              options={allianceColors.map((color) => ({
                label: color.localizedDescription,
                value: color.color,
              }))}
              selected={allianceColor}
              onChange={setAllianceColor}
            />
          </View>
        </>
      )}
      {hasTeam &&
        (scheduledAllianceTeams.length > 0 ? (
          <View style={{ gap: 8 }}>
            <LabelSmall>Team number</LabelSmall>
            <Picker
              options={scheduledAllianceTeams.map((number) => ({
                label:
                  scheduledMatch?.teams.find(
                    (team) => String(team.number) === number,
                  )?.displayNumber ?? number,
                value: number,
              }))}
              selected={validTeamNumber}
              onChange={setTeamNumber}
            />
          </View>
        ) : (
          <TextField
            label="Team number"
            placeholder="8033"
            value={teamNumber}
            onChangeText={setTeamNumber}
            keyboardType="number-pad"
          />
        ))}
      {scheduledMatch && hasTeam && scheduledAllianceTeams.length === 0 && (
        <BodyMedium>
          Match teams: {scheduledMatch.teams.map((t) => t.number).join(", ")}
        </BodyMedium>
      )}
    </View>
  );
}
