import type { PrismaClient } from "@lovat/db";
import { grade, rubric } from "@lovat/analysis/2026";
export { grade, rubric } from "@lovat/analysis/2026";
export async function gradeReport(db: PrismaClient, uuid: string) {
  await db.$transaction(async (tx) => {
    await tx.$queryRawUnsafe(
      'SELECT uuid FROM "ScoutReport" WHERE uuid = $1 FOR UPDATE',
      uuid,
    );
    const report = await tx.scoutReport.findUnique({
      where: { uuid },
      include: {
        events: true,
        trainingScores: { where: { rubricVersion: rubric } },
        trainingSession: {
          include: {
            trainingVideo: {
              include: { answerKeyReports: { include: { events: true } } },
            },
          },
        },
      },
    });
    if (!report?.training || report.trainingScores.length) return;
    const video = report.trainingSession?.trainingVideo,
      answer = video?.answerKeyReports.find(
        (r) => r.teamMatchKey === report.teamMatchKey,
      );
    if (!video || !answer) throw new Error("Training answer key unavailable");
    const result = grade(
      { ...report, mobility: report.fieldTraversal },
      { ...answer, mobility: answer.fieldTraversal },
      Array.isArray(video.excludedFields)
        ? video.excludedFields.filter((x): x is string => typeof x === "string")
        : [],
    );
    const json = (value: unknown) => JSON.parse(JSON.stringify(value));
    await tx.trainingScore.create({
      data: {
        reportUuid: uuid,
        answerKeyReportUuid: answer.uuid,
        rubricVersion: rubric,
        overallScore: result.overallScore,
        breakdown: json(result.breakdown),
        answerKeySnapshot: json(answer),
        submittedReportSnapshot: json({
          ...report,
          trainingSession: undefined,
          trainingScores: undefined,
        }),
      },
    });
  });
}
