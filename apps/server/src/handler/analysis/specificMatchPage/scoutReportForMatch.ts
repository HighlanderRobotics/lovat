import { reportReliabilityFilter } from "../reportReliabilityFilter.js";
import prismaClient from "../../../prismaClient.js";
import z from "zod";
import { createAnalysisHandler } from "../analysisHandler.js";
import { UserRole } from "@lovat/db";

export const scoutReportForMatch = createAnalysisHandler({
  params: {
    params: z.object({
      match: z.string(),
    }),
  },
  usesDataSource: false,
  shouldCache: false,
  calculateAnalysis: async ({ params }, ctx) => {
    const scoutReports = await prismaClient.scoutReport.findMany({
      where: {
        ...reportReliabilityFilter,
        training: false,
        teamMatchKey: params.match,
      },

      select: {
        uuid: true,
        scouterUuid: true,
        notes: true,
        noShow: true,
        startTime: true,
        robotBrokeDescription: true,
        scouter: {
          select: {
            name: true,
            sourceTeamNumber: true,
          },
        },
      },
    });

    return scoutReports.map((report) => ({
      ...report,
      scouter: {
        ...report.scouter,
        name:
          ctx.user.teamNumber === report.scouter.sourceTeamNumber
            ? report.scouter.name
            : `Scouter from ${report.scouter.sourceTeamNumber}`,
      },
      canModify:
        ctx.user?.role === UserRole.SCOUTING_LEAD &&
        ctx.user.teamNumber === report.scouter.sourceTeamNumber,
    }));
  },
});
