import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@lovat/db";
import {
  requireBucket,
  photoKey,
  photoOwner,
  storePhoto,
  verifyPhoto,
  type FormPhotoBucket,
} from "./formPhotos.js";
import { photoIndexId, responseKind, writeResponse } from "./formResponses.js";
import {
  formSchema,
  formResponseSchema,
  formSubmissionSchema,
  validFormAnswers,
} from "@lovat/api/dashboard";
import { z } from "zod";
import { HttpError } from "../errors.js";
import {
  input,
  Reply,
  notFound,
  type Context,
  type ServiceRouter,
} from "../http/router.js";

async function scout(ctx: Context) {
  const uuid = input(z.string().min(1), ctx.headers["x-scouter-uuid"]);
  return (
    (await ctx.db.scouter.findFirst({
      where: { uuid, sourceTeamNumber: ctx.collectionTeam!, archived: false },
      select: { uuid: true },
    })) ?? notFound("Scout not found on this team")
  );
}

type FormDB = Pick<
  Prisma.TransactionClient,
  "dashboardResource" | "dashboardResourceRevision"
>;
async function capturedForm(
  db: FormDB,
  owner: number,
  id: string,
  revision: string,
  actor: string,
) {
  const current = await db.dashboardResource.findUnique({
    where: { teamNumber_kind_id: { teamNumber: owner, kind: "forms", id } },
  });
  if (!current || current.deleted || current.private)
    notFound("Form unavailable");
  const historical =
    current.revision === revision
      ? current
      : await db.dashboardResourceRevision.findFirst({
          where: {
            teamNumber: owner,
            kind: "forms",
            resourceId: id,
            revision,
            deleted: false,
          },
        });
  if (!historical) notFound("Form version unavailable");
  const form = input(formSchema, current.payload),
    captured = input(formSchema, historical.payload);
  if (
    !form.acceptResponses ||
    !captured.committed ||
    !captured.acceptResponses ||
    !captured.version ||
    [form, captured].some(
      (f) =>
        f.eligibleScouterIds?.length && !f.eligibleScouterIds.includes(actor),
    )
  )
    throw new HttpError(
      403,
      "FORM_UNAVAILABLE",
      "This form is not available to this scouter",
    );
  return captured;
}
export function registerCustomForms(
  router: ServiceRouter,
  bucket?: FormPhotoBucket,
) {
  router.add("GET", "/collection/forms", "collection", async (ctx) => {
    const actor = await scout(ctx);
    const tournamentKey = input(
      z.string().min(1).max(128),
      ctx.query.tournament,
    );
    const teams = await ctx.db.teamTournament.findMany({
      where: { tournamentKey },
      select: { teamNumber: true },
      orderBy: { teamNumber: "asc" },
    });
    const rows = await ctx.db.dashboardResource.findMany({
      where: {
        teamNumber: ctx.collectionTeam!,
        kind: "forms",
        deleted: false,
        private: false,
      },
      orderBy: { id: "asc" },
    });
    const forms = rows.flatMap((row) => {
      const form = input(formSchema, row.payload);
      if (
        !form.committed ||
        !form.acceptResponses ||
        !form.version ||
        (form.eligibleScouterIds?.length &&
          !form.eligibleScouterIds.includes(actor.uuid))
      )
        return [];
      const {
        id,
        name,
        description,
        target,
        questions,
        version,
        assignments,
        shifts,
      } = form;
      return [
        {
          id,
          name,
          description,
          target,
          questions,
          version,
          assignments,
          shifts,
          revision: row.revision,
        },
      ];
    });
    return { forms, teams: teams.map((team) => team.teamNumber) };
  });
  router.add(
    "POST",
    "/collection/forms/:id/photos",
    "collection",
    async (ctx) => {
      const actor = await scout(ctx);
      const owner = ctx.collectionTeam!;
      const id = input(z.string().min(1).max(128), ctx.params.id);
      const body = input(
        z
          .object({
            responseId: z.string().uuid(),
            revision: z.string().uuid(),
            questionId: z.string().min(1).max(128),
            index: z.number().int().min(0).max(9),
            data: z.string().max(900000),
          })
          .strict(),
        ctx.body,
      );
      const form = await capturedForm(
        ctx.db,
        owner,
        id,
        body.revision,
        actor.uuid,
      );
      const q = form.questions.find(
        (q) => q.id === body.questionId && q.kind === "Photo",
      );
      if (!q || body.index >= q.maxPhotos)
        throw new HttpError(
          400,
          "INVALID_PHOTO",
          "Photo does not match this question",
        );
      const ref = await storePhoto(
        bucket,
        {
          owner,
          form: id,
          scout: actor.uuid,
          response: body.responseId,
          question: body.questionId,
          index: body.index,
        },
        body.data,
      );
      return { ref };
    },
  );
  router.add("GET", "/v1/manager/form-photos", "verified", async (ctx) => {
    const ref = input(z.string().max(500), ctx.query.ref);
    const owner = ctx.session?.user.teamNumber;
    const key = photoKey(ref);
    if (!owner || !key || photoOwner(ref) !== String(owner))
      notFound("Photo unavailable");
    // The index is written transactionally with the response. Staged objects are not readable.
    const index = await ctx.db.dashboardResource.findUnique({
      where: {
        teamNumber_kind_id: {
          teamNumber: owner,
          kind: "form-photo",
          id: photoIndexId(ref),
        },
      },
    });
    if (!index || index.deleted) notFound("Photo unavailable");
    const meta = input(
      z.object({ form: z.string(), response: z.string(), ref: z.string() }),
      index.payload,
    );
    if (meta.ref !== ref) notFound("Photo unavailable");
    const formId = meta.form,
      responseId = meta.response;
    const form = await ctx.db.dashboardResource.findUnique({
      where: {
        teamNumber_kind_id: { teamNumber: owner, kind: "forms", id: formId },
      },
    });
    if (!form || form.deleted || form.private) notFound("Photo unavailable");
    const row = await ctx.db.dashboardResource.findUnique({
      where: {
        teamNumber_kind_id: {
          teamNumber: owner,
          kind: responseKind(formId),
          id: responseId,
        },
      },
    });
    if (!row || row.deleted) notFound("Photo unavailable");
    const r = input(formResponseSchema, row.payload);
    if (
      r.voided ||
      !r.questions.some(
        (q) =>
          q.kind === "Photo" &&
          Array.isArray(r.answers[q.id]) &&
          (r.answers[q.id] as string[]).includes(ref),
      )
    )
      notFound("Photo unavailable");
    const { bytes, type } = await requireBucket(bucket).read(key);
    if (!["image/jpeg", "image/png", "image/webp"].includes(type))
      notFound("Photo unavailable");
    return new Reply(
      {
        data:
          "data:" + type + ";base64," + Buffer.from(bytes).toString("base64"),
      },
      200,
      { "Cache-Control": "private, no-store" },
    );
  });
  router.add(
    "POST",
    "/collection/forms/:id/responses",
    "collection",
    async (ctx) => {
      const actor = await scout(ctx);
      const owner = ctx.collectionTeam!;
      const id = input(z.string().min(1).max(128), ctx.params.id);
      const body = input(formSubmissionSchema, ctx.body);
      const requestHash = createHash("sha256")
        .update(JSON.stringify([id, body]))
        .digest("hex");
      const receiptKey = {
        teamNumber_commandId: { teamNumber: owner, commandId: body.id },
      };
      const replay = (r: { actorId: string; requestHash: string }) => {
        if (r.actorId !== actor.uuid || r.requestHash !== requestHash)
          throw new HttpError(
            409,
            "IDEMPOTENCY_MISMATCH",
            "Response ID already used",
          );
        return { id: body.id };
      };
      const existing = await ctx.db.dashboardResourceRevision.findUnique({
        where: receiptKey,
      });
      if (existing) return replay(existing);
      const first = await capturedForm(
        ctx.db,
        owner,
        id,
        body.revision,
        actor.uuid,
      );
      if (!validFormAnswers(first, body.answers))
        throw new HttpError(
          400,
          "INVALID_ANSWERS",
          "Answers do not match the captured questions",
        );
      const answers = { ...body.answers };
      // Bucket I/O occurs before the database transaction. Uploads are content-addressed,
      // so replaying after a lost acknowledgement never creates a second attachment.
      for (const q of first.questions) {
        const a = answers[q.id];
        if (q.kind !== "Photo" || !Array.isArray(a)) continue;
        answers[q.id] = await Promise.all(
          a.map((photo, index) => {
            const scope = {
              owner,
              form: id,
              scout: actor.uuid,
              response: body.id,
              question: q.id,
              index,
            };
            return photo.startsWith("data:image/")
              ? storePhoto(bucket, scope, photo)
              : verifyPhoto(bucket, scope, photo);
          }),
        );
      }
      return ctx.db.$transaction(async (tx) => {
        // The same lock as Dashboard edits prevents lost updates and makes retries safe.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(${owner})::text`;
        const receipt = await tx.dashboardResourceRevision.findUnique({
          where: {
            teamNumber_commandId: { teamNumber: owner, commandId: body.id },
          },
        });
        if (receipt) {
          if (
            receipt.actorId !== actor.uuid ||
            receipt.requestHash !== requestHash
          )
            throw new HttpError(
              409,
              "IDEMPOTENCY_MISMATCH",
              "Response ID already used",
            );
          return { id: body.id };
        }
        const captured = await capturedForm(
          tx,
          owner,
          id,
          body.revision,
          actor.uuid,
        );
        const target = captured.target;
        if (
          (target === "team" && (!body.team || body.match || body.alliance)) ||
          (target === "match" &&
            (!body.team || !body.match || body.alliance)) ||
          (target === "alliance" &&
            (body.team || !body.match || !body.alliance))
        )
          throw new HttpError(
            400,
            "INVALID_TARGET",
            "Select the correct form target",
          );
        const slots = await tx.teamMatchData.findMany({
          where: {
            tournamentKey: body.tournamentKey,
            ...(body.team ? { teamNumber: body.team } : {}),
          },
          select: {
            matchNumber: true,
            matchType: true,
            alliance: true,
            key: true,
            teamNumber: true,
          },
        });
        const matching =
          !body.match && body.team
            ? slots.length > 0 ||
              !!(await tx.teamTournament.findUnique({
                where: {
                  teamNumber_tournamentKey: {
                    teamNumber: body.team,
                    tournamentKey: body.tournamentKey,
                  },
                },
              }))
            : slots.some((slot) => {
                if (!body.match) return true;
                const match =
                  body.tournamentKey +
                  "_" +
                  (slot.matchType === "QUALIFICATION" ? "qm" : "em") +
                  slot.matchNumber;
                return (
                  slot.matchType !== "PRACTICE" &&
                  body.match === match &&
                  (!body.alliance ||
                    (slot.alliance?.toLowerCase() ??
                      (Number(slot.key.at(-1)) < 3 ? "red" : "blue")) ===
                      body.alliance)
                );
              });
        if (!matching)
          throw new HttpError(
            400,
            "INVALID_TARGET",
            "Target is not on this tournament schedule",
          );
        const response = {
          id: body.id,
          formId: id,
          version: captured.version,
          tournamentKey: body.tournamentKey,
          team: body.team,
          match: body.match,
          alliance: body.alliance,
          scouter: actor.uuid,
          receivedAt: new Date().toISOString(),
          answers,
          questions: captured.questions,
        };
        const prior = await tx.dashboardResource.findUnique({
          where: {
            teamNumber_kind_id: {
              teamNumber: owner,
              kind: responseKind(id),
              id: body.id,
            },
          },
        });
        if (prior)
          throw new HttpError(
            409,
            "IDEMPOTENCY_MISMATCH",
            "Response ID already used",
          );
        await writeResponse(tx, owner, input(formResponseSchema, response));
        await tx.dashboardResourceRevision.create({
          data: {
            teamNumber: owner,
            commandId: body.id,
            kind: responseKind(id),
            resourceId: body.id,
            actorId: actor.uuid,
            requestHash,
            revision: randomUUID(),
            payload: { id: body.id },
            deleted: false,
          },
        });
        return { id: body.id };
      });
    },
  );
}
