import {
  Member as MemberSchema,
  operations,
  Timestamp,
  type OperationInput,
  type OperationOutput,
} from "@lovat/contracts";
import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import type { Prisma } from "@lovat/db";
import type {
  Authorizer,
  Authorization,
} from "../../platform/authorization.js";
import { canonical, digest } from "../../platform/crypto.js";
import {
  lock,
  receipt,
  transaction,
  type Database,
  type Transaction,
} from "../../platform/database.js";
import { cursorCodec, etag, representation } from "../../platform/http.js";
import { requireAdmin } from "../../platform/policy.js";
import { fail } from "../../platform/problem.js";
import {
  session,
  type RouteBinding,
  type RouteResult,
} from "../../platform/routes.js";
import type { PreferencesService } from "../preferences/service.js";

const fields = {
  id: true,
  identityId: true,
  role: true,
  joinedAt: true,
  updatedAt: true,
  revision: true,
  workspaceDisplayNameOverride: true,
  labelRevision: true,
  identity: { select: { displayName: true, updatedAt: true, revision: true } },
} satisfies Prisma.AppMembershipSelect;
type Row = Prisma.AppMembershipGetPayload<{ select: typeof fields }>;
type Member = OperationOutput<"members.get">;
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const searchable = (name: string) => name.normalize("NFKC").toLowerCase();
const result = (data: Member) => ({ data, generatedAt: data.updatedAt });

function project(row: Row, state: Authorization): Member {
  if (row.role !== "member" && row.role !== "admin")
    fail(503, "authorization_state_unavailable");
  return {
    membershipId: row.id,
    userId: row.identityId,
    displayName: row.workspaceDisplayNameOverride ?? row.identity.displayName,
    workspaceDisplayNameOverride:
      state.role === "admin" ? row.workspaceDisplayNameOverride : null,
    role: row.role,
    joinedAt: row.joinedAt.toISOString(),
    capabilities: state.role === "admin" ? ["members:manage"] : [],
    revision: digest(
      canonical([row.revision, row.labelRevision, row.identity.revision]),
    ),
    updatedAt: new Date(
      Math.max(row.updatedAt.getTime(), row.identity.updatedAt.getTime()),
    ).toISOString(),
  };
}

async function read(tx: Transaction, workspaceId: string, id: string) {
  const row = await tx.appMembership.findFirst({
    where: { id, workspaceId, state: "active" },
    select: fields,
  });
  return row ?? fail(404, "resource_not_found");
}

export function memberRoutes(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
  revisionKey: string,
): RouteBinding[] {
  const cursor = cursorCodec(revisionKey);
  const promotionReceipt = Type.Object({
    data: operations["members.promote"].output,
    generatedAt: Timestamp,
  });
  const promotionFields = {
    ...fields,
    state: true,
    identity: {
      select: {
        ...fields.identity.select,
        issuer: true,
        subject: true,
        legacyUserId: true,
      },
    },
  } satisfies Prisma.AppMembershipSelect;
  return [
    {
      operationId: "members.promote",
      authentication: "session",
      maxBodyBytes: 24000,
      async handle(context) {
        const state = session(context);
        preferences.get(state);
        requireAdmin(state.role);
        if (
          Date.now() - new Date(state.session.authenticatedAt).getTime() >
          300000
        )
          fail(403, "reauthentication_required");
        const workspace = state.workspace!;
        const input = context.input as OperationInput<"members.promote">;
        const targets = [...input.members].sort((a, b) =>
          byText(a.membershipId, b.membershipId),
        );
        const ids = targets.map(({ membershipId }) => membershipId);
        if (new Set(ids).size !== ids.length) fail(422, "duplicate_membership");
        const where = { workspaceId: workspace.id, id: { in: ids } };
        const candidate = await db.appMembership.findMany({
          where,
          select: promotionFields,
        });
        if (candidate.length !== ids.length) fail(404, "resource_not_found");
        const identities = candidate.map(({ identity }) => ({
          issuer: identity.issuer,
          subject: identity.subject,
        }));
        return authorizer.mutateIdentities(
          identities,
          async (tx, orderedScopes) => {
            await lock(tx, "workspace-members:" + workspace.id);
            await authorizer.lockCurrent(tx, state);
            for (const id of ids) await lock(tx, "member-label:" + id);
            const rows = await tx.appMembership.findMany({
              where,
              select: promotionFields,
              orderBy: { id: "asc" },
            });
            if (rows.length !== ids.length) fail(404, "resource_not_found");
            const entry = await receipt(
              tx,
              {
                principalId: state.identityId,
                workspaceId: workspace.id,
                operationId: "members.promote",
                key: context.key,
              },
              { members: targets },
            );
            const revisions = new Map(
              rows.map(({ identity }) => [
                authorizer.identityScope(identity.issuer, identity.subject),
                String(identity.revision),
              ]),
            );
            const publish = (response: {
              data: OperationOutput<"members.promote">;
              generatedAt: string;
              replayed?: boolean;
            }) => ({
              result: response,
              revisions: orderedScopes.map((scope) => revisions.get(scope)!),
            });
            if (entry.previous) {
              if (!Value.Check(promotionReceipt, entry.previous.result))
                fail(503, "projection_unavailable");
              return publish({ ...entry.previous.result, replayed: true });
            }
            for (const [index, row] of rows.entries()) {
              if (row.state !== "active" || row.role !== "member")
                fail(
                  409,
                  "eligibility_changed",
                  "Membership " + row.id + " is no longer eligible.",
                );
              const dto = project(row, state);
              if (
                etag(representation(dto, dto.updatedAt)) !== targets[index].etag
              )
                fail(
                  412,
                  "revision_conflict",
                  "Membership " + row.id + " changed.",
                );
            }
            const identityIds = rows.map((row) => row.identityId);
            const legacyIds = rows.flatMap(({ identity }) =>
              identity.legacyUserId ? [identity.legacyUserId] : [],
            );
            if (
              legacyIds.length &&
              (await tx.teamSwitchGrant.count({
                where: { userId: { in: legacyIds } },
              }))
            )
              fail(
                409,
                "eligibility_changed",
                "A Lovat operator manages this account's team membership.",
              );
            await tx.user.updateMany({
              where: {
                id: { in: legacyIds },
                teamNumber: workspace.teamNumber,
                role: "ANALYST",
              },
              data: { role: "SCOUTING_LEAD" },
            });
            await tx.appMembership.updateMany({
              where: { ...where, state: "active", role: "member" },
              data: { role: "admin", revision: { increment: 1 } },
            });
            const updated = await tx.appIdentity.updateManyAndReturn({
              where: { id: { in: identityIds } },
              data: { revision: { increment: 1 } },
              select: { issuer: true, subject: true, revision: true },
            });
            for (const row of updated) {
              revisions.set(
                authorizer.identityScope(row.issuer, row.subject),
                String(row.revision),
              );
            }
            await tx.appAudit.createMany({
              data: rows.map((row) => ({
                actorId: state.identityId,
                workspaceId: workspace.id,
                operationId: "members.promote",
                resourceId: row.id,
                revision: row.revision + 1,
              })),
            });
            await tx.appOutbox.createMany({
              data: rows.map((row) => ({
                aggregateId: row.id,
                revision: row.revision + 1,
                eventType: "member.promoted",
                payload: { membershipId: row.id, workspaceId: workspace.id },
              })),
            });
            const response = {
              data: {
                promotedIds: ids,
                role: "admin" as const,
                membershipRevision: digest(
                  canonical(rows.map(({ id, revision }) => [id, revision + 1])),
                ),
              },
              generatedAt: new Date().toISOString(),
            };
            await entry.save(response);
            return publish(response);
          },
        );
      },
    },
    {
      operationId: "members.list",
      authentication: "session",
      queries: ["q", "role", "eligibleForPromotion", "cursor", "limit"],
      validator: true,
      async handle(context) {
        const state = session(context);
        preferences.get(state);
        requireAdmin(state.role);
        const workspaceId = state.workspace!.id;
        const {
          role,
          eligibleForPromotion,
          limit: rawLimit,
          cursor: page,
        } = context.query;
        const q = searchable((context.query.q ?? "").trim());
        const limit = Number(rawLimit ?? 50);
        if (
          [...q].length > 80 ||
          (role !== undefined && role !== "member" && role !== "admin") ||
          (eligibleForPromotion !== undefined &&
            eligibleForPromotion !== "true" &&
            eligibleForPromotion !== "false") ||
          (rawLimit !== undefined && !/^\d{1,3}$/.test(rawLimit)) ||
          !Number.isInteger(limit) ||
          limit < 1 ||
          limit > 100
        )
          fail(400, "invalid_query");
        return transaction(db, async (tx) => {
          await authorizer.lockCurrent(tx, state);
          const rows = await tx.appMembership.findMany({
            where: { workspaceId, state: "active" },
            select: fields,
            orderBy: { id: "asc" },
            take: 1001,
          });
          if (rows.length > 1000) fail(503, "projection_too_large");
          const items = rows
            .map((row) => project(row, state))
            .filter(
              (member) =>
                (!q || searchable(member.displayName).includes(q)) &&
                (!role || member.role === role) &&
                (eligibleForPromotion === undefined ||
                  (member.role === "member") ===
                    (eligibleForPromotion === "true")),
            )
            .sort(
              (a, b) =>
                byText(searchable(a.displayName), searchable(b.displayName)) ||
                byText(a.membershipId, b.membershipId),
            );
          const revision = digest(canonical(items));
          const filter = digest(
            canonical([
              workspaceId,
              state.identityId,
              q,
              role ?? null,
              eligibleForPromotion ?? null,
              limit,
            ]),
          );
          let start = 0;
          if (page) {
            const saved = cursor.decode<{
              filter: string;
              revision: string;
              last: string;
            }>(page);
            if (saved.filter !== filter) fail(400, "invalid_cursor");
            if (saved.revision !== revision) fail(409, "cursor_expired");
            const index = items.findIndex(
              (member) => member.membershipId === saved.last,
            );
            if (index < 0) fail(409, "cursor_expired");
            start = index + 1;
          }
          const entries = items.slice(start, start + limit);
          const last = entries.at(-1);
          const workspace = await tx.appWorkspace.findUniqueOrThrow({
            where: { id: workspaceId },
            select: { createdAt: true },
          });
          const generatedAt = items.reduce(
            (time, member) =>
              time > member.updatedAt ? time : member.updatedAt,
            workspace.createdAt.toISOString(),
          );
          return {
            data: {
              items: entries,
              nextCursor:
                last && start + entries.length < items.length
                  ? cursor.encode({ filter, revision, last: last.membershipId })
                  : null,
            },
            generatedAt,
            dataRevision: revision,
          };
        });
      },
    },
    {
      operationId: "members.get",
      authentication: "session",
      validator: true,
      async handle(context) {
        const state = session(context);
        if (!state.workspace || !state.role) fail(404, "resource_not_found");
        preferences.get(state);
        return transaction(db, async (tx) => {
          await authorizer.lockCurrent(tx, state);
          return result(
            project(
              await read(tx, state.workspace!.id, context.params.membershipId),
              state,
            ),
          );
        });
      },
    },
    {
      operationId: "members.remove",
      authentication: "session",
      finalAuthorization: "revocation-acknowledgement",
      async handle(context) {
        const state = session(context);
        preferences.get(state);
        requireAdmin(state.role);
        if (
          Date.now() - new Date(state.session.authenticatedAt).getTime() >
          300000
        )
          fail(403, "reauthentication_required");
        const expected = context.request.headers.get("if-match");
        if (!expected) fail(428, "precondition_required");
        if (!/^"[A-Za-z0-9_-]{43}"$/.test(expected))
          fail(400, "invalid_validator");
        const workspace = state.workspace!;
        const id = context.params.membershipId;
        const where = { id, workspaceId: workspace.id };
        const candidate = await db.appMembership.findFirst({
          where,
          select: promotionFields,
        });
        if (!candidate) fail(404, "resource_not_found");
        const { issuer, subject } = candidate.identity;
        return authorizer.mutateIdentity<RouteResult>(
          issuer,
          subject,
          async (tx) => {
            await lock(tx, "workspace-members:" + workspace.id);
            await authorizer.lockCurrent(tx, state);
            await lock(tx, "member-label:" + id);
            const row = await tx.appMembership.findFirst({
              where,
              select: promotionFields,
            });
            if (!row) fail(404, "resource_not_found");
            const entry = await receipt(
              tx,
              {
                principalId: state.identityId,
                workspaceId: workspace.id,
                operationId: "members.remove",
                key: context.key,
              },
              { id, expected },
            );
            if (entry.previous) {
              return {
                result: { data: null, status: 204, replayed: true },
                revisions: [String(row.identity.revision)],
              };
            }
            if (row.state !== "active") fail(404, "resource_not_found");
            if (
              row.identity.legacyUserId &&
              (await tx.teamSwitchGrant.count({
                where: { userId: row.identity.legacyUserId },
              }))
            )
              fail(
                409,
                "eligibility_changed",
                "A Lovat operator manages this account’s team membership.",
              );
            const dto = project(row, state);
            if (etag(representation(dto, dto.updatedAt)) !== expected)
              fail(412, "revision_conflict");
            if (
              row.role === "admin" &&
              (await tx.appMembership.count({
                where: {
                  workspaceId: workspace.id,
                  role: "admin",
                  state: "active",
                },
              })) <= 1
            )
              fail(409, "last_admin");
            const next = await tx.appMembership.update({
              where: { id },
              data: { state: "removed", revision: { increment: 1 } },
              select: { revision: true },
            });
            await tx.appSession.updateMany({
              where: {
                identityId: row.identityId,
                activeWorkspaceId: workspace.id,
                revokedAt: null,
              },
              data: { activeWorkspaceId: null, revision: { increment: 1 } },
            });
            if (row.identity.legacyUserId)
              await tx.user.updateMany({
                where: {
                  id: row.identity.legacyUserId,
                  teamNumber: workspace.teamNumber,
                },
                data: { teamNumber: null, role: "ANALYST" },
              });
            const identity = await tx.appIdentity.update({
              where: { id: row.identityId },
              data: { revision: { increment: 1 } },
              select: { revision: true },
            });
            await tx.appAudit.create({
              data: {
                operationId: "members.remove",
                actorId: state.identityId,
                resourceId: id,
                workspaceId: workspace.id,
                revision: next.revision,
              },
            });
            await tx.appOutbox.create({
              data: {
                aggregateId: id,
                revision: next.revision,
                eventType: "member.removed",
                payload: {
                  membershipId: id,
                  workspaceId: workspace.id,
                  identityId: row.identityId,
                },
              },
            });
            await entry.save({ removed: true });
            return {
              result: { data: null, status: 204 },
              revisions: [String(identity.revision)],
            };
          },
        );
      },
    },
    {
      operationId: "members.update",
      authentication: "session",
      validator: true,
      maxBodyBytes: 4096,
      async handle(context) {
        const state = session(context);
        preferences.get(state);
        requireAdmin(state.role);
        const workspaceId = state.workspace!.id;
        const id = context.params.membershipId;
        const input = context.input as OperationInput<"members.update">;
        const name =
          input.workspaceDisplayNameOverride?.normalize("NFC").trim() ?? null;
        if (
          name !== null &&
          (!name || [...name].length > 80 || /\p{Cc}/u.test(name))
        )
          fail(422, "invalid_display_name");
        const expected = context.request.headers.get("if-match");
        if (!expected) fail(428, "precondition_required");
        if (!/^"[A-Za-z0-9_-]{43}"$/.test(expected))
          fail(400, "invalid_validator");
        return transaction(db, async (tx) => {
          await lock(tx, "member-label:" + id);
          await authorizer.lockCurrent(tx, state);
          await tx.$queryRaw`
            SELECT m.id FROM "AppMembership" m
            JOIN "AppIdentity" i ON i.id = m."identityId"
            WHERE m.id = ${id} AND m."workspaceId" = ${workspaceId} AND m.state = 'active'
            FOR UPDATE OF m FOR SHARE OF i
          `;
          const current = await read(tx, workspaceId, id);
          const entry = await receipt(
            tx,
            {
              principalId: state.identityId,
              workspaceId,
              operationId: "members.update",
              key: context.key,
            },
            { id, name, expected },
          );
          if (entry.previous) {
            const value = entry.previous.result;
            if (!Value.Check(MemberSchema, value))
              fail(503, "projection_unavailable");
            return { ...result(value), replayed: true };
          }
          let data = project(current, state);
          if (etag(representation(data, data.updatedAt)) !== expected)
            fail(412, "revision_conflict");
          if (current.workspaceDisplayNameOverride !== name) {
            const updated = await tx.appMembership.update({
              where: { id, revision: current.revision, state: "active" },
              data: {
                workspaceDisplayNameOverride: name,
                labelRevision: { increment: 1 },
              },
              select: fields,
            });
            await tx.appAudit.create({
              data: {
                actorId: state.identityId,
                workspaceId,
                operationId: "members.update",
                resourceId: id,
                revision: updated.labelRevision,
              },
            });
            await tx.appOutbox.create({
              data: {
                aggregateId: id,
                revision: updated.labelRevision,
                eventType: "member.label.updated",
                payload: { membershipId: id, workspaceId },
              },
            });
            data = project(updated, state);
          }
          await entry.save(data);
          return result(data);
        });
      },
    },
  ];
}
