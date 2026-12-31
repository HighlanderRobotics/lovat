import { MatchType, type MatchIdentity } from "../models/match";
import { AllianceColor } from "../models/AllianceColor";
import type { Target } from "../forms/model";

export type SelectionKind = "lovat" | "team" | "match" | "alliance";
export type SelectionDetails = {
  teamNumber?: number;
  matchIdentity?: MatchIdentity;
  allianceColor?: AllianceColor;
};

export function positiveNumber(value: string) {
  const number = Number(value);
  return /^\d+$/.test(value.trim()) &&
    Number.isSafeInteger(number) &&
    number > 0
    ? number
    : undefined;
}

/** Form keys intentionally differ from Lovat display labels. Practice matches
 * are only supported by standard Lovat scouting. */
export function formMatchKey(identity: MatchIdentity) {
  if (
    identity.matchType === MatchType.Practice ||
    !Number.isSafeInteger(identity.matchNumber) ||
    identity.matchNumber <= 0
  )
    return null;
  return (
    identity.tournamentKey +
    "_" +
    (identity.matchType === MatchType.Qualifier ? "qm" : "em") +
    identity.matchNumber
  );
}

export function formTarget(
  target: Exclude<SelectionKind, "lovat">,
  details: SelectionDetails | null,
): Target | null {
  if (!details) return null;
  const team = details.teamNumber;
  const validTeam =
    team !== undefined && Number.isSafeInteger(team) && team > 0;
  if (target === "team")
    return validTeam ? { team, match: null, alliance: null } : null;
  const match = details.matchIdentity && formMatchKey(details.matchIdentity);
  if (!match) return null;
  if (target === "match")
    return validTeam ? { team, match, alliance: null } : null;
  return details.allianceColor
    ? {
        team: null,
        match,
        alliance: details.allianceColor === AllianceColor.Red ? "red" : "blue",
      }
    : null;
}
