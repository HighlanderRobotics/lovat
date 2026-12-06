import { FavoriteInput, FavoriteState, Timestamp } from "@lovat/contracts";
import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import type {
  Authorizer,
  Authorization,
} from "../../platform/authorization.js";
import {
  receipt,
  type Database,
  type Transaction,
} from "../../platform/database.js";
import { etag, representation } from "../../platform/http.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";

const Result = Type.Object(
  { data: FavoriteState, generatedAt: Timestamp },
  { additionalProperties: false },
);

export function favoriteRoutes(
  db: Database,
  authorizer: Authorizer,
): RouteBinding[] {
  async function read(tx: Transaction, state: Authorization, teamId: string) {
    const mapping = await tx.appResourceMapping.findUnique({
      where: { id: teamId },
    });
    if (mapping?.kind !== "team") fail(404, "resource_not_found");
    const team = await tx.team.findUnique({
      where: { number: Number(mapping.legacyKey) },
      select: { number: true },
    });
    if (!team) fail(404, "resource_not_found");
    const row = await tx.appTeamFavorite.findUnique({
      where: {
        identityId_teamNumber: {
          identityId: state.identityId,
          teamNumber: team.number,
        },
      },
    });
    const updatedAt =
      row?.updatedAt ??
      (
        await tx.appIdentity.findUniqueOrThrow({
          where: { id: state.identityId },
          select: { createdAt: true },
        })
      ).createdAt;
    return {
      number: team.number,
      revision: row?.revision ?? 0,
      result: {
        data: {
          teamId,
          isFavorite: row?.isFavorite ?? false,
          revision: String(row?.revision ?? 0),
        },
        generatedAt: updatedAt.toISOString(),
      },
    };
  }

  function scope(state: Authorization) {
    return "team-favorites:" + state.identityId;
  }

  return [
    {
      operationId: "team.favorite.get",
      authentication: "session",
      validator: true,
      async handle(context) {
        const state = session(context);
        const teamId = context.params.teamId;
        const userScope = scope(state);
        await authorizer.ensureResultScope(userScope);
        return (
          await authorizer.results({
            scopes: [userScope],
            key: "team-favorite:v1:" + teamId,
            ttl: 120,
            decode: (value) => (Value.Check(Result, value) ? value : undefined),
            compute: async () => (await read(db, state, teamId)).result,
          })
        ).value;
      },
    },
    {
      operationId: "team.favorite.set",
      authentication: "session",
      validator: true,
      async handle(context) {
        const state = session(context);
        const teamId = context.params.teamId;
        const workspaceId = state.workspace?.id ?? "personal";
        const expected = context.request.headers.get("if-match");
        if (!expected) fail(428, "precondition_required");
        if (!/^"[A-Za-z0-9_-]{43}"$/.test(expected))
          fail(400, "invalid_validator");
        const { isFavorite } = context.input as Static<typeof FavoriteInput>;
        const userScope = scope(state);
        try {
          return await authorizer.mutations.mutate([userScope], async (tx) => {
            await authorizer.lockCurrent(tx, state);
            const entry = await receipt(
              tx,
              {
                principalId: state.identityId,
                workspaceId,
                operationId: "team.favorite.set",
                key: context.key,
              },
              { teamId, expected, isFavorite },
            );
            const current = await read(tx, state, teamId);
            if (entry.previous) {
              const parsed = entry.previous.result;
              if (!Value.Check(Result, parsed))
                fail(503, "projection_unavailable");
              return {
                result: { ...parsed, replayed: true },
                revisions: ["0"],
              };
            }
            let result = current.result;
            if (
              etag(representation(result.data, result.generatedAt)) !== expected
            )
              fail(412, "revision_conflict");
            if (result.data.isFavorite !== isFavorite) {
              const row = await tx.appTeamFavorite.upsert({
                where: {
                  identityId_teamNumber: {
                    identityId: state.identityId,
                    teamNumber: current.number,
                  },
                },
                create: {
                  identityId: state.identityId,
                  teamNumber: current.number,
                  isFavorite,
                },
                update: { isFavorite, revision: { increment: 1 } },
              });
              result = {
                data: { teamId, isFavorite, revision: String(row.revision) },
                generatedAt: row.updatedAt.toISOString(),
              };
              await tx.appAudit.create({
                data: {
                  actorId: state.identityId,
                  workspaceId: state.workspace?.id,
                  operationId: "team.favorite.set",
                  resourceId: teamId,
                  revision: row.revision,
                },
              });
              await tx.appOutbox.create({
                data: {
                  aggregateId: state.identityId + ":" + teamId,
                  revision: row.revision,
                  eventType: "team.favorite.updated",
                  payload: { identityId: state.identityId, teamId, isFavorite },
                },
              });
            }
            await entry.save(result);
            return { result, revisions: ["0"] };
          });
        } catch (error) {
          await authorizer.mutations
            .reconcile([userScope], async () => ["0"])
            .catch(() => {});
          throw error;
        }
      },
    },
  ];
}
