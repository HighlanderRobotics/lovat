import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import {
  ServiceRouter,
  input,
  user,
  writable,
  team,
  notFound,
} from "../http/router.js";
import { HttpError } from "../errors.js";
import { teamContext } from "../domain/teamSwitch.js";

export function registerApiKeys(router: ServiceRouter) {
  const path = "/v1/manager/apikey";
  const scope = (ctx: import("../http/router.js").Context) => ({
    userId: user(ctx).id,
    OR: [{ sourceTeamNumber: null }, { sourceTeamNumber: team(ctx) }],
  });
  router.add("GET", path, "lead", async (ctx) =>
    ctx.db.apiKey.findMany({
      where: scope(ctx),
      select: {
        uuid: true,
        name: true,
        createdAt: true,
        lastUsed: true,
        requests: true,
      },
      orderBy: { createdAt: "desc" },
      take: 1000,
    }),
  );
  router.add("POST", path, "lead", async (ctx) => {
    writable(ctx);
    const { name } = input(
      z.object({ name: z.string().trim().min(1).max(200) }),
      ctx.query,
    );
    const apiKey = "lvt-" + randomBytes(32).toString("hex");
    await ctx.db.apiKey.create({
      data: {
        name,
        userId: user(ctx).id,
        ...(teamContext(user(ctx)) !== undefined
          ? { sourceTeamNumber: team(ctx) }
          : {}),
        keyHash: createHash("sha256").update(apiKey).digest("hex"),
      },
    });
    return { apiKey };
  });
  router.add("PATCH", path, "lead", async (ctx) => {
    writable(ctx);
    const data = input(
      z.object({
        uuid: z.string().min(1),
        name: z.string().trim().min(1).max(200),
      }),
      ctx.query,
    );
    await ctx.db.apiKey.update({
      where: { uuid: data.uuid, ...scope(ctx) },
      data: { name: data.name },
    });
    return "Key successfully renamed";
  });
  router.add("DELETE", path, "lead", async (ctx) => {
    writable(ctx);
    const { uuid } = input(z.object({ uuid: z.string().min(1) }), ctx.query);
    const key = await ctx.db.apiKey.findUnique({
      where: { uuid },
      select: {
        userId: true,
        sourceTeamNumber: true,
        user: { select: { teamNumber: true } },
      },
    });
    if (!key) notFound("API key not found");
    const ownerTeam = key.sourceTeamNumber ?? key.user.teamNumber;
    if (
      ownerTeam !== user(ctx).teamNumber ||
      (key.userId !== user(ctx).id && user(ctx).role !== "SCOUTING_LEAD")
    ) {
      throw new HttpError(403, "FORBIDDEN", "You cannot revoke this API key");
    }
    await ctx.db.apiKey.delete({ where: { uuid } });
    return "Key successfully revoked";
  });
}
