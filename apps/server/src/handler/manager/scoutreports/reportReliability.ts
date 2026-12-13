import {
  ReportReliability,
  reportBonus,
  reportEvidence,
  screeningPolicy,
  systemReasons,
} from "@lovat/db";

export function classifyReportReliability(report: {
  tournamentKey: string;
  matchType: string;
  autoClimb: string;
  endgameClimb: string;
  events: Parameters<typeof reportEvidence>[0];
}): ReportReliability {
  if (report.matchType === "PRACTICE") {
    return ReportReliability.UNVERIFIED;
  }
  const bonus = reportBonus(
    report.tournamentKey,
    report.autoClimb,
    report.endgameClimb,
  );
  const evidence = reportEvidence(report.events, bonus);
  return systemReasons(screeningPolicy(report.tournamentKey), evidence).length >
    0
    ? ReportReliability.FLAGGED_SYSTEM
    : ReportReliability.UNVERIFIED;
}
