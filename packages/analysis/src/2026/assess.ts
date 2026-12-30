import { rules2026 } from "@lovat/games/2026";
import { eventActions } from "@lovat/games/2026";
import type { ReportSubmission } from "@lovat/contracts/games/2026";
export function plausible2026(
  data: Pick<ReportSubmission, "events" | "autoClimb" | "endgameClimb">,
  officialScore?: number,
) {
  const fuel = data.events.reduce(
    (sum, event) =>
      sum + (eventActions[event[1]] === "STOP_SCORING" ? (event[3] ?? 0) : 0),
    0,
  );
  const total =
    fuel +
    (data.autoClimb === "SUCCEEDED" ? rules2026.autoClimbPoints : 0) +
    (rules2026.endgamePoints[data.endgameClimb] ?? 0);
  return (
    total <= rules2026.reportFlagThreshold &&
    (officialScore === undefined || fuel <= officialScore)
  );
}
