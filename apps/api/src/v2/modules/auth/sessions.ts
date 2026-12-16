import type { Redis } from "ioredis";
import type { Database } from "../../platform/database.js";
import type { Authorization } from "../../platform/authorization.js";
import { summary } from "../../platform/authorization.js";
import type { SessionSummary } from "@lovat/contracts";
import { cursorCodec } from "../../platform/http.js";
import { fail } from "../../platform/problem.js";

export class SessionList {
  constructor(
    private db: Database,
    private redis: Redis,
    private namespace: string,
    private cursorKey: string,
  ) {}
  async list(state: Authorization, options: Record<string, string>) {
    const status = options.status ?? "active";
    if (
      !["active", "all"].includes(status) ||
      (options.limit && !/^[1-9]\d?$/.test(options.limit))
    )
      fail(400, "invalid_request");
    const limit = options.limit ? Number(options.limit) : 50;
    if (limit > 50) fail(400, "invalid_request");
    const codec = cursorCodec(this.cursorKey);
    let snapshot: {
      id: string;
      identityId: string;
      status: string;
      revision: string;
      expires: number;
      items: SessionSummary[];
    };
    let offset = 0;
    if (options.cursor) {
      const cursor = codec.decode<{
        id: string;
        identityId: string;
        status: string;
        revision: string;
        offset: number;
        expires: number;
      }>(options.cursor);
      if (
        cursor.identityId !== state.identityId ||
        cursor.status !== status ||
        cursor.revision !== state.revision ||
        !Number.isSafeInteger(cursor.offset) ||
        cursor.offset < 0
      )
        fail(400, "invalid_cursor");
      if (cursor.expires <= Date.now()) fail(409, "cursor_expired");
      const raw = await this.redis.get(
        `${this.namespace}:sessions:${cursor.id}`,
      );
      if (!raw) fail(409, "cursor_expired");
      snapshot = JSON.parse(raw);
      offset = cursor.offset;
    } else {
      const rows = await this.db.appSession.findMany({
        where: {
          identityId: state.identityId,
          ...(status === "active"
            ? {
                revokedAt: null,
                idleExpiresAt: { gt: new Date() },
                absoluteExpiresAt: { gt: new Date() },
              }
            : {}),
        },
        orderBy: [{ lastSeenAt: "desc" }, { id: "desc" }],
        take: 1001,
      });
      if (rows.length > 1000) fail(503, "projection_too_large");
      snapshot = {
        id: crypto.randomUUID(),
        identityId: state.identityId,
        status,
        revision: state.revision,
        expires: Date.now() + 900000,
        items: rows.map((row) => summary(row, state.sessionId)),
      };
      if (snapshot.items.length > limit)
        await this.redis.set(
          `${this.namespace}:sessions:${snapshot.id}`,
          JSON.stringify(snapshot),
          "PX",
          900000,
        );
    }
    const items = snapshot.items.slice(offset, offset + limit);
    // Revocation status must not lag even though last-seen ordering is frozen.
    const current = await this.db.appSession.findMany({
      where: {
        id: { in: items.map((item) => item.id) },
        identityId: state.identityId,
      },
      select: {
        id: true,
        revokedAt: true,
        idleExpiresAt: true,
        absoluteExpiresAt: true,
      },
    });
    for (const item of items) {
      item.current = item.id === state.sessionId;
      const row = current.find((entry) => entry.id === item.id);
      item.status =
        !row || row.revokedAt
          ? "revoked"
          : Math.min(
                row.idleExpiresAt.getTime(),
                row.absoluteExpiresAt.getTime(),
              ) <= Date.now()
            ? "expired"
            : "active";
    }
    return {
      items:
        status === "active"
          ? items.filter((item) => item.status === "active")
          : items,
      nextCursor:
        offset + limit < snapshot.items.length
          ? codec.encode({
              id: snapshot.id,
              identityId: state.identityId,
              status,
              revision: state.revision,
              expires: snapshot.expires,
              offset: offset + limit,
            })
          : null,
    };
  }
}
