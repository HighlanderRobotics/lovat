import type { Response } from "express";
import {
  type ComparisonReport,
  reportBonus,
  reportEvidence,
  reviewReasons,
  screeningPolicy,
  systemReasons,
  UserRole,
} from "@lovat/db";
import type { AuthenticatedRequest } from "../../../lib/middleware/requireAuth.js";
import db from "../../../prismaClient.js";
import { scoutReportSourceFilter } from "../../analysis/scoutReportSourceFilter.js";

export async function getReportScreening(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const { user } = req;
  if (user.role !== UserRole.SCOUTING_LEAD || user.teamNumber == null) {
    res.status(403).send("Scouting lead required");
    return;
  }

  const tournamentKey = req.params.tournamentKey;
  if (typeof tournamentKey !== "string" || !tournamentKey.trim()) {
    res.status(400).send("Tournament required");
    return;
  }

  // Keep both source rules in force, including any tournament exclusion.
  const reports = await db.scoutReport.findMany({
    where: {
      AND: [
        scoutReportSourceFilter(user),
        {
          teamMatchData: { tournamentKey, matchType: { not: "PRACTICE" } },
          reliability: { in: ["UNVERIFIED", "VERIFIED", "FLAGGED_SYSTEM"] },
        },
      ],
    },
    select: {
      uuid: true,
      teamMatchKey: true,
      reliability: true,
      autoClimb: true,
      endgameClimb: true,
      scouter: { select: { sourceTeamNumber: true } },
      teamMatchData: {
        select: {
          teamNumber: true,
          matchType: true,
          matchNumber: true,
          alliance: true,
          match: {
            select: {
              status: true,
              alliances: { select: { color: true, score: true } },
            },
          },
        },
      },
      events: {
        select: { time: true, action: true, points: true, quantity: true },
      },
    },
    orderBy: [{ teamMatchKey: "asc" }, { uuid: "asc" }],
  });

  const policy = screeningPolicy(tournamentKey);
  const slots = new Map<string, ComparisonReport[]>();
  const candidates = reports.map((report) => {
    const { match, alliance } = report.teamMatchData;
    const score =
      match?.status === "COMPLETED"
        ? match.alliances.find((a) => a.color === alliance)?.score
        : null;
    const bonus = reportBonus(
      tournamentKey,
      report.autoClimb,
      report.endgameClimb,
    );
    const evidence = {
      ...reportEvidence(report.events, bonus),
      source: report.scouter.sourceTeamNumber,
    };
    const reasons = systemReasons(policy, evidence, score);

    if (
      report.reliability === "VERIFIED" ||
      (report.reliability === "UNVERIFIED" && !reasons.length)
    ) {
      const group = slots.get(report.teamMatchKey) ?? [];
      group.push(evidence);
      slots.set(report.teamMatchKey, group);
    }
    return { report, evidence, reasons };
  });

  const items = [];
  for (const { report, evidence, reasons } of candidates) {
    if (
      evidence.source !== user.teamNumber ||
      report.reliability === "VERIFIED"
    ) {
      continue;
    }

    if (report.reliability === "FLAGGED_SYSTEM" && !reasons.length) {
      reasons.push("EXISTING_SYSTEM_FLAG");
    }
    const system = reasons.length > 0;
    if (!system) {
      reasons.push(
        ...reviewReasons(
          policy,
          evidence,
          slots.get(report.teamMatchKey) ?? [],
        ),
      );
    }
    if (reasons.length) {
      const { teamNumber, matchType, matchNumber } = report.teamMatchData;
      items.push({
        uuid: report.uuid,
        teamNumber,
        matchType,
        matchNumber,
        reliability: report.reliability,
        recommendation: system ? "SYSTEM" : "REVIEW",
        reasons,
      });
    }
  }
  res.set("Cache-Control", "private, no-store").status(200).json({ items });
}
