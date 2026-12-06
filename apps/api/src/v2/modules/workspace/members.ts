import {
  Member as MemberSchema,
  type OperationInput,
  type OperationOutput,
} from "@lovat/contracts";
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
import { session, type RouteBinding } from "../../platform/routes.js";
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
  return [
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
