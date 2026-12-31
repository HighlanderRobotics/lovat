import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { SchedulePicker } from "../collection/ui/SchedulePicker";
import {
  formMatchKey,
  type SelectionDetails,
} from "../collection/selectionDetails";
import {
  MatchType,
  MatchIdentityLocalizationFormat,
  localizeMatchIdentity,
} from "../models/match";
import { AllianceColor } from "../models/AllianceColor";
import { useMatchScheduleStore } from "../services";
import type { Form } from "./model";

export function FormScheduleSelection({
  event,
  scout,
  form,
  catalogTeams,
  onChanged,
}: {
  event: string;
  scout: string;
  form: Form;
  catalogTeams: readonly number[];
  onChanged: (details: SelectionDetails | null) => void;
}) {
  const schedule = useMatchScheduleStore((s) => s.data);
  const matches = useMemo(
    () =>
      schedule?.tournamentKey === event
        ? schedule.matches.filter((m) => m.matchType !== 2)
        : [],
    [schedule, event],
  );
  type Match = (typeof matches)[number];
  const identity = (m: Match) => ({
    tournamentKey: event,
    matchType: m.matchType === 0 ? MatchType.Qualifier : MatchType.Elimination,
    matchNumber: m.matchNumber,
  });
  const key = (m: Match) => formMatchKey(identity(m))!;
  const [match, setMatch] = useState("");
  const [team, setTeam] = useState("");
  const [alliance, setAlliance] = useState("");
  const selectedMatch = matches.find((m) => key(m) === match);
  const shiftFor = (m: Match) =>
    form.shifts.find(
      (s) =>
        s.level === (m.matchType === 0 ? "qualification" : "elimination") &&
        s.start <= m.matchNumber &&
        s.end >= m.matchNumber,
    );
  const matchAssigned = (m: Match) =>
    Object.values(shiftFor(m)?.slots ?? {}).some((people) =>
      people.includes(scout),
    );
  const teamAssigned = (n: number) => {
    if (form.target === "team")
      return !!form.assignments[String(n)]?.includes(scout);
    if (!selectedMatch) return false;
    const slot = selectedMatch.teams.find((t) => t.number === n);
    if (!slot?.alliance) return false;
    const station =
      selectedMatch.teams
        .filter((t) => t.alliance === slot.alliance)
        .findIndex((t) => t.number === n) + 1;
    return !!shiftFor(selectedMatch)?.slots[
      (slot.alliance === "red" ? "R" : "B") + station
    ]?.includes(scout);
  };
  const teamOptions = [
    ...new Set(
      form.target === "team"
        ? [
            ...catalogTeams,
            ...matches.flatMap((m) => m.teams.map((t) => t.number)),
          ]
        : (selectedMatch?.teams.map((t) => t.number) ?? []),
    ),
  ].sort((a, b) => Number(teamAssigned(b)) - Number(teamAssigned(a)) || a - b);
  const validTeam = teamOptions.includes(Number(team))
    ? Number(team)
    : undefined;
  const selectedIdentity = selectedMatch ? identity(selectedMatch) : undefined;

  useEffect(() => {
    if (form.target === "team") {
      onChanged(validTeam ? { teamNumber: validTeam } : null);
    } else if (!selectedIdentity) {
      onChanged(null);
    } else if (form.target === "match") {
      onChanged(
        validTeam
          ? { teamNumber: validTeam, matchIdentity: selectedIdentity }
          : null,
      );
    } else {
      onChanged(
        alliance
          ? {
              matchIdentity: selectedIdentity,
              allianceColor:
                alliance === "red" ? AllianceColor.Red : AllianceColor.Blue,
            }
          : null,
      );
    }
    // Identity is reconstructed from the schedule, so depend on the primitive keys.
  }, [
    form.target,
    match,
    validTeam,
    alliance,
    selectedMatch,
    event,
    onChanged,
  ]);

  const matchOptions = [...matches]
    .sort(
      (a, b) =>
        Number(matchAssigned(b)) - Number(matchAssigned(a)) ||
        a.matchType - b.matchType ||
        a.matchNumber - b.matchNumber,
    )
    .map((m) => ({
      value: key(m),
      label: localizeMatchIdentity(
        identity(m),
        MatchIdentityLocalizationFormat.Long,
      ),
      description: matchAssigned(m) ? "Assigned to you" : undefined,
    }));

  return (
    <View style={{ gap: 16 }}>
      {form.target !== "team" && (
        <SchedulePicker
          label="Match"
          options={matchOptions}
          selected={selectedMatch ? match : ""}
          onChange={(value) => {
            if (value !== match) {
              setTeam("");
              setAlliance("");
            }
            setMatch(value);
          }}
          emptyTitle="No matches found"
          emptyDescription="Download the match schedule or enter details manually."
        />
      )}
      {form.target !== "alliance" &&
        (form.target === "team" || selectedMatch) && (
          <SchedulePicker
            label="Team"
            options={teamOptions.map((n) => ({
              value: String(n),
              label: String(n),
              description: teamAssigned(n) ? "Assigned to you" : undefined,
            }))}
            selected={validTeam ? team : ""}
            onChange={setTeam}
            emptyTitle="No teams found"
            emptyDescription="Enter the team number manually."
          />
        )}
      {form.target === "alliance" && selectedMatch && (
        <SchedulePicker
          label="Alliance"
          options={["red", "blue"].map((v) => ({
            value: v,
            label: v === "red" ? "Red alliance" : "Blue alliance",
            description: shiftFor(selectedMatch)?.slots[v]?.includes(scout)
              ? "Assigned to you"
              : undefined,
          }))}
          selected={alliance}
          onChange={setAlliance}
        />
      )}
    </View>
  );
}
