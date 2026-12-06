import type { Transaction } from "./database.js";

/** Keep opaque resource identities stable when imports refresh legacy rows. */
export async function resourceIds(
  db: Pick<Transaction, "appResourceMapping">,
  kind: string,
  legacyKeys: readonly string[],
) {
  const keys = [...new Set(legacyKeys)];
  const rows = await db.appResourceMapping.findMany({
    where: { kind, legacyKey: { in: keys } },
  });
  const ids = new Map(rows.map(({ id, legacyKey }) => [legacyKey, id]));
  const missing = keys.filter((key) => !ids.has(key));
  if (missing.length) {
    await db.appResourceMapping.createMany({
      data: missing.map((legacyKey) => ({ kind, legacyKey })),
      skipDuplicates: true,
    });
    const created = await db.appResourceMapping.findMany({
      where: { kind, legacyKey: { in: missing } },
    });
    for (const { id, legacyKey } of created) ids.set(legacyKey, id);
  }
  return ids;
}
