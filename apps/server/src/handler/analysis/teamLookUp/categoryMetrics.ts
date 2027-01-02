import z from "zod";
import prismaClient from "../../../prismaClient.js";
import { metricsCategory, metricToName } from "../analysisConstants.js";
import { arrayAndAverageTeams } from "../coreAnalysis/arrayAndAverageTeams.js";
import { createAnalysisHandler } from "../analysisHandler.js";
import { reportReliabilityFilter } from "../reportReliabilityFilter.js";
import { scoutReportSourceFilter } from "../scoutReportSourceFilter.js";
import { dataSourceRuleToArray } from "../dataSourceRule.js";

export const categoryMetrics = createAnalysisHandler({
  params: {
    query: z.object({ tournamentKey: z.string().min(1).max(100).optional() }),
    params: z.object({
      team: z.preprocess((x) => Number(x), z.number()),
    }),
  },

  usesDataSource: true,
  shouldCache: true,
  createKey: ({ params, query }) => {
    return {
      key: [
        "categoryMetrics",
        params.team.toString(),
        query.tournamentKey ?? "all",
      ],
      teamDependencies: [params.team],
      tournamentDependencies: query.tournamentKey ? [query.tournamentKey] : [],
    };
  },
  calculateAnalysis: async ({ params, query }, ctx) => {
    const teamRow = await prismaClient.team.findUnique({
      where: { number: params.team },
      select: { number: true },
    });

    if (!teamRow) {
      return { error: "TEAM_DOES_NOT_EXIST" };
    }

    const event = query.tournamentKey;
    const selectedUser = event
      ? {
          ...ctx.user,
          tournamentSourceRule: {
            mode: "INCLUDE",
            items: dataSourceRuleToArray(ctx.dataSource.tournaments, [event]),
          },
        }
      : ctx.user;
    const reportCount = await prismaClient.scoutReport.count({
      where: {
        training: false,
        AND: [reportReliabilityFilter, scoutReportSourceFilter(selectedUser)],
        teamMatchData: {
          teamNumber: params.team,
          matchType: { not: "PRACTICE" },
        },
      },
    });

    if (reportCount === 0) {
      return { error: "NO_DATA_FOR_TEAM" };
    }

    const noShowReports = await prismaClient.scoutReport.findMany({
      where: {
        training: false,
        noShow: true,
        AND: [reportReliabilityFilter, scoutReportSourceFilter(selectedUser)],
        teamMatchData: {
          teamNumber: params.team,
          matchType: { not: "PRACTICE" },
        },
      },
      select: { teamMatchKey: true },
    });
    const result: Record<string, any> = {
      noShows: new Set(noShowReports.map((report) => report.teamMatchKey)).size,
    };
    if (noShowReports.length === reportCount) {
      return result;
    }

    for (const metric of metricsCategory) {
      const teamAverageAndTimeLine = (
        await arrayAndAverageTeams(selectedUser, {
          teams: [params.team],
          metric,
        })
      )[params.team];
      result[metricToName[metric]] = teamAverageAndTimeLine.average;
    }

    return result;
  },
});
