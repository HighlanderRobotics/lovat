import { randomUUID } from "node:crypto";
import type { Prisma } from "@lovat/db";
import {
  postMatchDefinition,
  postMatchSubmission,
  validPostMatchAnswers,
} from "@lovat/api/dashboard";
import { HttpError } from "../errors.js";
import {
  input,
  pageSchema,
  team,
  writable,
  type ServiceRouter,
} from "../http/router.js";

export function registerPostMatch(router: ServiceRouter) {
  router.add(
    "GET",
    "/collection/post-match-questions",
    "collection",
    async (ctx) => {
      const current = await ctx.db.dashboardResource.findFirst({
        where: {
          teamNumber: ctx.collectionTeam!,
          kind: "post-match",
          id: "post-match",
          deleted: false,
        },
        select: { revision: true, payload: true },
      });
      return current
        ? {
            revision: current.revision,
            questions: input(postMatchDefinition, current.payload).questions,
          }
        : null;
    },
  );
  router.add(
    "GET",
    "/v1/manager/post-match-responses",
    "verified",
    async (ctx) => {
      writable(ctx);
      const { take, skip } = input(pageSchema, ctx.query);
      const rows = await ctx.db.dashboardResource.findMany({
        where: {
          teamNumber: team(ctx),
          kind: "post-match-response",
          deleted: false,
        },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        take: Math.min(take, 100) + 1,
        skip,
        select: { payload: true },
      });
      const limit = Math.min(take, 100);
      return {
        items: rows.slice(0, limit).map((row) => row.payload),
        nextSkip: rows.length > limit ? skip + limit : null,
      };
    },
  );
}

// Write only to team-scoped storage. Never embed answers in the canonical match report,
// which is visible to other teams and may be exported through QR or scouting alliances.
export async function savePostMatchResponse(
  tx: Prisma.TransactionClient,
  owner: number,
  report: {
    uuid: string;
    scouterUuid: string;
    teamNumber: number;
    tournamentKey: string;
    matchType: string;
    matchNumber: number;
  },
  raw: unknown,
) {
  if (raw === undefined) return;
  const submission = input(postMatchSubmission, raw);
  const version = await tx.dashboardResourceRevision.findFirst({
    where: {
      teamNumber: owner,
      kind: "post-match",
      resourceId: "post-match",
      revision: submission.revision,
      deleted: false,
    },
    select: { payload: true },
  });
  const definition = version && input(postMatchDefinition, version.payload);
  if (!definition || !validPostMatchAnswers(definition, submission))
    throw new HttpError(
      400,
      "INVALID_POST_MATCH_ANSWERS",
      "Custom answers do not match your team's question definition",
    );
  const key = {
    teamNumber: owner,
    kind: "post-match-response",
    id: report.uuid,
  };
  const payload = {
    ...report,
    questions: definition.questions,
    ...submission,
  } as Prisma.InputJsonValue;
  await tx.dashboardResource.create({
    data: {
      ...key,
      ownerId: report.scouterUuid,
      revision: randomUUID(),
      payload,
    },
  });
}
