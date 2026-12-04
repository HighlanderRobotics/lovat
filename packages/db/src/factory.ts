import "dotenv/config";
import { ConnectionRetryAdapter } from "./connection-retry.js";
import { PrismaClient } from "./generated/prisma/client.js";

export function createDb(
  connectionString = process.env.DATABASE_URL,
  options: {
    max?: number;
    connectionTimeoutMillis?: number;
    statement_timeout?: number;
  } = {},
) {
  if (!connectionString) throw new Error("DATABASE_URL is required");
  const url = new URL(connectionString);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("DATABASE_URL must be a PostgreSQL connection URL");
  }

  const adapter = new ConnectionRetryAdapter({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 300_000,
    ...options,
  });
  return new PrismaClient({ adapter });
}
