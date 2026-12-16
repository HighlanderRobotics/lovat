import { operations, type OperationInput } from "@lovat/contracts";
import { Type } from "@sinclair/typebox";
import { Timestamp } from "@lovat/contracts";
import { Value } from "@sinclair/typebox/value";
import { z } from "zod";
import { enqueue } from "../../../domain/effects.js";
import type { Authorizer } from "../../platform/authorization.js";
import {
  lock,
  receipt,
  transaction,
  type Database,
} from "../../platform/database.js";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";

const ContactReceipt = Type.Object({
  data: operations["contact.create"].output,
  generatedAt: Timestamp,
});
export function contactRoute(
  db: Database,
  authorizer: Authorizer,
  recipient: string | undefined,
): RouteBinding {
  const destination = z.email().safeParse(recipient?.trim());
  return {
    operationId: "contact.create",
    authentication: "session",
    maxBodyBytes: 4096,
    async handle(context) {
      const state = session(context);
      const input = context.input as OperationInput<"contact.create">;
      const subject = input.subject.normalize("NFC").trim();
      const message = input.message
        .replaceAll("\r\n", "\n")
        .normalize("NFC")
        .trim();
      if (
        !subject ||
        [...subject].length > 120 ||
        /\p{Cc}/u.test(subject) ||
        !message ||
        [...message].length > 280 ||
        /\p{Cc}/u.test(message.replace(/[\n\t]/g, ""))
      )
        fail(422, "invalid_contact_message");
      return transaction(db, async (tx) => {
        await lock(tx, "contact:" + state.identityId);
        await authorizer.lockCurrent(tx, state);
        const entry = await receipt(
          tx,
          {
            principalId: state.identityId,
            workspaceId: "personal",
            operationId: "contact.create",
            key: context.key,
          },
          { subject, message },
        );
        const previous = entry.previous?.result;
        if (previous) {
          if (!Value.Check(ContactReceipt, previous))
            fail(503, "projection_unavailable");
          return { ...previous, status: 202, replayed: true };
        }
        if (!destination.success) fail(503, "contact_unavailable");
        const recent = await tx.appAudit.count({
          where: {
            actorId: state.identityId,
            operationId: "contact.create",
            createdAt: { gt: new Date(Date.now() - 3600000) },
          },
        });
        if (recent >= 5) fail(429, "rate_limited");
        const data = {
          contactId: crypto.randomUUID(),
          status: "accepted" as const,
        };
        const audit = await tx.appAudit.create({
          data: {
            actorId: state.identityId,
            workspaceId: state.workspace?.id,
            operationId: "contact.create",
            resourceId: data.contactId,
            revision: 1,
          },
        });
        await enqueue(tx, "app-contact:" + data.contactId, {
          kind: "email.send",
          to: destination.data,
          subject,
          text: [
            message,
            "",
            "Support request: " + data.contactId,
            "Account: " + state.identityId,
            ...(state.user.emailVerified && state.email
              ? ["Verified email: " + state.email]
              : []),
            ...(state.workspace ? ["Workspace: " + state.workspace.id] : []),
          ].join("\n"),
        });
        const result = { data, generatedAt: audit.createdAt.toISOString() };
        await entry.save(result);
        return { ...result, status: 202 };
      });
    },
  };
}
