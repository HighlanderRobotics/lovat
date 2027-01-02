import z from "zod";
import prismaClient from "../../../prismaClient.js";
import { nonEventMetric } from "../coreAnalysis/nonEventMetric.js";
import { MetricsBreakdown } from "../analysisConstants.js";
import { createAnalysisHandler } from "../analysisHandler.js";
import { reportReliabilityFilter } from "../reportReliabilityFilter.js";
import { scoutReportSourceFilter } from "../scoutReportSourceFilter.js";

export const breakdownMetrics = createAnalysisHandler({
  params: {
    params: z.object({
      team: z.preprocess((x) => Number(x), z.number()),
    }),
  },
  usesDataSource: true,
  shouldCache: true,
  createKey: async ({ params }) => {
    return {
      key: ["breakdownMetrics", params.team.toString()],
      teamDependencies: [params.team],
      tournamentDependencies: [],
    };
  },
  calculateAnalysis: async ({ params }, ctx) => {
    const teamRow = await prismaClient.team.findUnique({
      where: { number: params.team },
      select: { number: true },
    });

    if (!teamRow) {
      return { error: "TEAM_DOES_NOT_EXIST" };
    }

    const reportCount = await prismaClient.scoutReport.count({
      where: {
        training: false,
        AND: [reportReliabilityFilter, scoutReportSourceFilter(ctx.user)],
        noShow: false,
        teamMatchData: {
          teamNumber: params.team,
          matchType: { not: "PRACTICE" },
        },
      },
    });
    if (reportCount === 0) {
      return { error: "NO_DATA_FOR_TEAM" };
    }

    const result: Record<string, any> = {};
    for (const [key, metric] of Object.entries(MetricsBreakdown)) {
      const data = await nonEventMetric(ctx.user, {
        team: params.team,
        metric: metric,
      });

      const valid = Object.values(data).some((val) => Boolean(val));

      if (valid) {
        result[key] = data;
      }
    }

    return result;
  },
});
