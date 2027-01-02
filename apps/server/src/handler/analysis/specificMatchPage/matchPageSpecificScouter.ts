import { reportReliabilityFilter } from "../reportReliabilityFilter.js";
import prismaClient from "../../../prismaClient.js";
import z from "zod";
import {
  Metric,
  FlippedRoleMap,
  specificMatchPageMetrics,
  metricToName,
} from "../analysisConstants.js";
import {
  AutoClimbReverseMap,
  EndgameClimbReverseMap,
  FeederTypeReverseMap,
} from "../../manager/managerConstants.js";
import { autoPathScouter } from "./autoPathScouter.js";
import { averageScoutReport } from "../coreAnalysis/averageScoutReport.js";
import { createAnalysisHandler } from "../analysisHandler.js";
import { scoutReportSourceFilter } from "../scoutReportSourceFilter.js";

export const matchPageSpecificScouter = createAnalysisHandler({
  params: {
    params: z.object({
      uuid: z.string(),
    }),
  },
  usesDataSource: false,
  shouldCache: false,
  calculateAnalysis: async ({ params }, ctx) => {
    const scoutReport = await prismaClient.scoutReport.findFirst({
      where: {
        ...reportReliabilityFilter,
        training: false,
        uuid: params.uuid,
        ...scoutReportSourceFilter(ctx.user),
      },
      select: {
        uuid: true,
        teamMatchKey: true,
        startTime: true,
        notes: true,
        noShow: true,
        robotBrokeDescription: true,
        driverAbility: true,
        defenseEffectiveness: true,
        robotRoles: true,
        endgameClimb: true,
        autoClimb: true,
        feederTypes: true,
        accuracy: true,
      },
    });

    if (!scoutReport) return {} as any;
    if (scoutReport.noShow) {
      return {
        noShow: true,
        note: scoutReport.notes,
        timeStamp: scoutReport.startTime,
        robotRoles: [],
        feederType: [],
        autoPath: {
          autoPoints: 0,
          positions: [],
          match: scoutReport.teamMatchKey,
          tournamentName: "",
        },
      };
    }

    const metrics = [
      Metric.totalPoints,
      Metric.autoPoints,
      Metric.autoClimbStartTime,
      Metric.contactDefenseTime,
      Metric.campingDefenseTime,
      Metric.totalDefenseTime,
      Metric.fuelPerSecond,
      Metric.feedingRate,
      Metric.feedsPerMatch,
      Metric.l1StartTime,
      Metric.volleysPerMatch,
      Metric.totalBallsFed,
    ];

    const agg = await averageScoutReport(ctx.user, {
      scoutReportUuid: scoutReport.uuid,
      metrics,
    });

    const rawAutoClimbStartTime = agg[Metric.autoClimbStartTime];

    const output: any = {
      totalPoints: agg[Metric.totalPoints],
      autoPoints: agg[Metric.autoPoints],
      driverAbility: scoutReport.driverAbility,
      accuracy: scoutReport.accuracy,
      totalBallsFed: agg[Metric.totalBallsFed],
      volleys: agg[Metric.volleysPerMatch],
      defenseEffectiveness: scoutReport.defenseEffectiveness,
      robotRoles: scoutReport.robotRoles.map((role) => FlippedRoleMap[role]),
      climb: EndgameClimbReverseMap[scoutReport.endgameClimb],
      autoClimb: AutoClimbReverseMap[scoutReport.autoClimb],
      autoClimbStartTime:
        rawAutoClimbStartTime !== null && rawAutoClimbStartTime !== undefined
          ? 2 * 60 + 33 - rawAutoClimbStartTime
          : 0,
      contactDefenseTime: agg[Metric.contactDefenseTime] ?? 0,
      campingDefenseTime: agg[Metric.campingDefenseTime] ?? 0,
      totalDefenseTime: agg[Metric.totalDefenseTime] ?? 0,
      scoringRate: agg[Metric.fuelPerSecond] ?? 0,
      feedingRate: agg[Metric.feedingRate] ?? 0,
      feeds: agg[Metric.feedsPerMatch] ?? 0,
      feederType: (scoutReport.feederTypes || []).map(
        (f) => FeederTypeReverseMap[f],
      ),
      climbResult: EndgameClimbReverseMap[scoutReport.endgameClimb],
      climbStartTime: agg[Metric.l1StartTime] ?? 0,
      autoPath: await autoPathScouter(ctx.user, {
        matchKey: scoutReport.teamMatchKey,
        scoutReportUuid: scoutReport.uuid,
      }),
      note: scoutReport.notes,
      robotBrokeDescription: scoutReport.robotBrokeDescription,
      timeStamp: scoutReport.startTime,
    };

    const aggregateData = await averageScoutReport(ctx.user, {
      scoutReportUuid: scoutReport.uuid,
      metrics: specificMatchPageMetrics,
    });

    for (const metric of specificMatchPageMetrics) {
      output[metricToName[metric]] = aggregateData[metric];
    }

    return output;
  },
});
