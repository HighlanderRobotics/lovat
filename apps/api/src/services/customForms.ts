import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@lovat/db";
import {
  formSchema,
  formSubmissionSchema,
  validFormAnswers,
} from "@lovat/api/dashboard";
import { z } from "zod";
import { HttpError } from "../errors.js";
import {
  input,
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

export function registerCustomForms(router: ServiceRouter) {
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
        const key = { teamNumber: owner, kind: "forms", id };
        const current = await tx.dashboardResource.findUnique({
          where: { teamNumber_kind_id: key },
        });
        if (!current || current.deleted || current.private)
          notFound("Form unavailable");
        const historical =
          current.revision === body.revision
            ? current
            : await tx.dashboardResourceRevision.findFirst({
                where: {
                  teamNumber: owner,
                  kind: "forms",
                  resourceId: id,
                  revision: body.revision,
                  deleted: false,
                },
              });
        if (!historical) notFound("Form version unavailable");
        const form = input(formSchema, current.payload);
        const captured = input(formSchema, historical.payload);
        if (
          !form.acceptResponses ||
          !captured.committed ||
          !captured.acceptResponses ||
          !captured.version ||
          (captured.eligibleScouterIds?.length &&
            !captured.eligibleScouterIds.includes(actor.uuid)) ||
          (form.eligibleScouterIds?.length &&
            !form.eligibleScouterIds.includes(actor.uuid))
        )
          throw new HttpError(
            403,
            "FORM_UNAVAILABLE",
            "This form is not available to this scouter",
          );
        if (!validFormAnswers(captured, body.answers))
          throw new HttpError(
            400,
            "INVALID_ANSWERS",
            "Answers do not match the captured questions",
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
          team: body.team,
          match: body.match,
          alliance: body.alliance,
          scouter: actor.uuid,
          receivedAt: new Date().toISOString(),
          answers: body.answers,
          questions: captured.questions,
        };
        const next = formSchema.safeParse({
          ...form,
          responses: [...form.responses, response],
        });
        if (
          !next.success ||
          Buffer.byteLength(JSON.stringify(next.data)) > 512 * 1024
        )
          throw new HttpError(
            409,
            "FORM_CAPACITY",
            "Form response storage is full",
          );
        const payload = next.data as Prisma.InputJsonValue;
        const revision = randomUUID();
        await tx.dashboardResource.update({
          where: { teamNumber_kind_id: key },
          data: { payload, revision },
        });
        await tx.dashboardResourceRevision.create({
          data: {
            teamNumber: owner,
            commandId: body.id,
            kind: "forms",
            resourceId: id,
            actorId: actor.uuid,
            requestHash,
            revision,
            payload,
            deleted: false,
          },
        });
        return { id: body.id };
      });
    },
  );
}
