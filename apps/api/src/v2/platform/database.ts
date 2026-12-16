import type { PrismaClient, Prisma } from "@lovat/db";
import { digest, canonical } from "./crypto.js";
import { fail } from "./problem.js";

export type Database = PrismaClient;
export type Transaction = Prisma.TransactionClient;
export type Json = Prisma.InputJsonValue;
export const json = (value: unknown): Json => JSON.parse(JSON.stringify(value));

export async function lock(tx: Transaction, key: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;
}

export function transaction<T>(
  db: Database,
  action: (tx: Transaction) => Promise<T>,
) {
  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET LOCAL statement_timeout = '1500ms'`;
      await tx.$executeRaw`SET LOCAL lock_timeout = '500ms'`;
      return action(tx);
    },
    { maxWait: 500, timeout: 2000 },
  );
}

export async function receipt(
  tx: Transaction,
  scope: {
    principalId: string;
    workspaceId: string;
    operationId: string;
    key: string;
  },
  input: unknown,
) {
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(scope.key))
    fail(400, "invalid_idempotency_key");
  await lock(tx, `receipt:${canonical(scope)}`);
  const inputHash = digest(canonical(input));
  const previous = await tx.appReceipt.findUnique({
    where: { principalId_workspaceId_operationId_key: scope },
  });
  if (previous && previous.inputHash !== inputHash)
    fail(409, "idempotency_mismatch");
  return {
    previous,
    async save(result: unknown) {
      await tx.appReceipt.create({
        data: {
          ...scope,
          inputHash,
          result: json(result),
          expiresAt: new Date(Date.now() + 7 * 86400000),
        },
      });
    },
  };
}
