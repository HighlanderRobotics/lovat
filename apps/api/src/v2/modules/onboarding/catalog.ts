import type { Database } from "../../platform/database.js";
import { cursorCodec } from "../../platform/http.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";

interface TeamRow {
  number: number;
  name: string;
  priority: number;
  approved: boolean | null;
  verified: boolean | null;
}

export function onboardingCatalog(
  db: Database,
  revisionKey: string,
): RouteBinding {
  const cursor = cursorCodec(revisionKey);
  return {
    operationId: "onboarding.teams.search",
    authentication: "session",
    queries: ["q", "cursor", "limit"],
    async handle(context) {
      const state = session(context);
      if (state.workspace) fail(403, "account_ineligible");
      const q = context.query.q?.trim();
      const limit = Number(context.query.limit ?? 30);
      if (
        !q ||
        q.length > 80 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 50
      ) {
        fail(400, "invalid_request");
      }
      let after: Pick<TeamRow, "priority" | "number"> = {
        priority: -1,
        number: 0,
      };
      if (context.query.cursor) {
        const saved = cursor.decode<
          typeof after & { identity: string; q: string; expires: number }
        >(context.query.cursor);
        if (saved.identity !== state.identityId || saved.q !== q)
          fail(400, "invalid_cursor");
        if (saved.expires <= Date.now()) fail(409, "cursor_expired");
        after = saved;
      }
      const prefix = /^\d+$/.test(q);
      const term = q.replace(/[\\%_]/g, "\\$&");
      const rows = await db.$queryRaw<TeamRow[]>`
        SELECT catalog.*, registration."teamApproved" AS approved,
          registration."emailVerified" AS verified
        FROM (
          SELECT "number", "name",
            CASE WHEN "number"::text = ${q} THEN 0 ELSE 1 END AS priority
          FROM "Team"
          WHERE (${prefix} AND "number"::text LIKE ${term + "%"})
            OR "name" ILIKE ${"%" + term + "%"}
        ) AS catalog
        LEFT JOIN "RegisteredTeam" AS registration USING ("number")
        WHERE (catalog.priority, catalog.number) > (${after.priority}, ${after.number})
        ORDER BY catalog.priority, catalog.number
        LIMIT ${limit + 1}
      `;
      const page = rows.slice(0, limit);
      const keys = page.map(({ number }) => String(number));
      const where = { kind: "team", legacyKey: { in: keys } };
      const mappings = await db.appResourceMapping.findMany({ where });
      const ids = new Map(mappings.map(({ id, legacyKey }) => [legacyKey, id]));
      const missing = keys.filter((key) => !ids.has(key));
      if (missing.length) {
        await db.appResourceMapping.createMany({
          data: missing.map((legacyKey) => ({ legacyKey, kind: "team" })),
          skipDuplicates: true,
        });
        const created = await db.appResourceMapping.findMany({
          where: { kind: "team", legacyKey: { in: missing } },
        });
        for (const { id, legacyKey } of created) ids.set(legacyKey, id);
      }
      const last = page.at(-1);
      return {
        data: {
          items: page.map((row) => ({
            teamId: ids.get(String(row.number)),
            teamNumber: row.number,
            name: row.name,
            registrationState:
              row.approved === null
                ? "unregistered"
                : row.approved && row.verified
                  ? "registered"
                  : "pendingOther",
          })),
          nextCursor:
            rows.length > limit && last
              ? cursor.encode({
                  identity: state.identityId,
                  q,
                  priority: last.priority,
                  number: last.number,
                  expires: Date.now() + 300000,
                })
              : null,
        },
      };
    },
  };
}
