import type { Response } from "express";
import z from "zod";
import type { AuthenticatedRequest } from "../../../lib/middleware/requireAuth.js";
import prismaClient from "../../../prismaClient.js";
import { scoutReportSourceFilter } from "../../analysis/scoutReportSourceFilter.js";

const reportId = z.string().min(1);

export const getScoutReportFlag = async (
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> => {
  // This represents the caller's vote, not the report's aggregate status.
  res.set("Cache-Control", "private, no-store");

  const uuid = reportId.safeParse(req.params.uuid);
  if (!uuid.success) {
    res.status(400).send(uuid.error);
    return;
  }

  const report = await prismaClient.scoutReport.findFirst({
    where: {
      uuid: uuid.data,
      ...scoutReportSourceFilter(req.user),
    },
    select: {
      flaggedBy: {
        where: { id: req.user.id },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!report) {
    res.status(404).send("Cannot find scout report");
    return;
  }

  res.status(200).json({ flagged: report.flaggedBy.length > 0 });
};
