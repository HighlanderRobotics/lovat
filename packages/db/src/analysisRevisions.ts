import type { Prisma, PrismaClient } from "./generated/prisma/client.js";

export async function recordAnalysisRevision(
  tx: Prisma.TransactionClient,
  teamNumber: number,
): Promise<string> {
  await tx.$queryRaw`SELECT lovat_record_metric_subjects(ARRAY[${teamNumber}::integer])::text`;
  const row = await tx.analysisRevision.findUniqueOrThrow({
    where: { teamNumber },
    select: { revision: true },
  });
  return row.revision.toString();
}

export function analysisRevisionTransactions(db: PrismaClient) {
  return {
    withLocks<T>(
      scopes: readonly string[],
      work: (tx: Prisma.TransactionClient) => Promise<T>,
    ) {
      return db.$transaction(async (tx) => {
        for (const scope of scopes) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"lovat:scoped-cache:" + scope}, 0))`;
        }
        return work(tx);
      });
    },
  };
}
