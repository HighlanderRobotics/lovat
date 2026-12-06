import type { Prisma, PrismaClient } from "./generated/prisma/client.js";

export async function recordAnalysisRevision(
  tx: Prisma.TransactionClient,
  teamNumber: number,
): Promise<string> {
  const row = await tx.analysisRevision.upsert({
    where: { teamNumber },
    create: { teamNumber, revision: 1n },
    update: { revision: { increment: 1n } },
  });
  const revision = row.revision.toString();

  await tx.apiOutbox.upsert({
    where: { dedupeKey: "analysis:" + teamNumber + ":" + revision },
    update: {},
    create: {
      dedupeKey: "analysis:" + teamNumber + ":" + revision,
      kind: "cache.revision",
      payload: { kind: "cache.revision", teamNumber, revision },
    },
  });

  return revision;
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
