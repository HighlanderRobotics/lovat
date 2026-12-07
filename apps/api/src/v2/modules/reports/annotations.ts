import {
  ReportFlag,
  ReportNotes,
  Timestamp,
  type OperationInput,
  type OperationOutput,
} from "@lovat/contracts";
import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import type {
  Authorizer,
  Authorization,
} from "../../platform/authorization.js";
import { canonical, digest, equal, hmac } from "../../platform/crypto.js";
import {
  lock,
  receipt,
  transaction,
  type Database,
  type Transaction,
} from "../../platform/database.js";
import { etag, representation } from "../../platform/http.js";
import { fail } from "../../platform/problem.js";
import {
  session,
  type RouteBinding,
  type RouteContext,
} from "../../platform/routes.js";
import { noteRevision, registerReportId, visibleReport } from "./source.js";
import { createEventScheduleService } from "../events/schedule.js";
import type { PreferencesService } from "../preferences/service.js";
import { projectReport } from "./detail.js";

type Source = Awaited<ReturnType<typeof visibleReport>>;
const FlagResult = Type.Object({
  data: ReportFlag,
  generatedAt: Timestamp,
  version: Type.Integer(),
});
const NotesResult = Type.Object({
  data: ReportNotes,
  generatedAt: Timestamp,
  version: Type.Integer(),
});
const normalizeNote = (text: string) => text.replaceAll("\r\n", "\n");

export function reportAnnotationRoutes(
  db: Database,
  authorizer: Authorizer,
  revisionKey: string,
  preferences: PreferencesService,
): RouteBinding[] {
  function result<
    T extends { data: unknown; generatedAt: string; version: number },
  >(
    projection: T,
    context: RouteContext,
    state: Authorization,
    resource: "flag" | "notes",
    reading = false,
  ) {
    const scope = digest(
      canonical([
        resource,
        state.identityId,
        state.workspace?.id,
        context.params.reportId,
      ]),
    );
    const payload = scope + "." + projection.version;
    const dataRevision = payload + "." + hmac(revisionKey, payload);
    const minimum = reading
      ? context.request.headers.get("x-lovat-min-revision")
      : null;
    if (minimum) {
      const [key, version, signature, extra] = minimum.split(".");
      if (
        !key ||
        !/^\d{1,10}$/.test(version ?? "") ||
        !signature ||
        extra !== undefined ||
        minimum.length > 110 ||
        !equal(signature, hmac(revisionKey, key + "." + version))
      )
        fail(400, "invalid_revision");
      if (key !== scope) fail(409, "revision_scope_mismatch");
      if (Number(version) > projection.version)
        fail(503, "revision_not_available");
    }
    return {
      data: projection.data,
      generatedAt: projection.generatedAt,
      dataRevision,
    };
  }

  function precondition(context: RouteContext) {
    const tag = context.request.headers.get("if-match");
    if (!tag) fail(428, "precondition_required");
    if (!/^"[A-Za-z0-9_-]{43}"$/.test(tag)) fail(400, "invalid_validator");
    return tag;
  }

  async function flag(
    tx: Transaction,
    state: Authorization,
    source: Source,
    reportId: string,
  ) {
    const identity = await tx.appIdentity.findUniqueOrThrow({
      where: { id: state.identityId },
      select: { createdAt: true, legacyUserId: true },
    });
    const stored = await tx.appReportFlag.findUnique({
      where: {
        reportId_identityId: { reportId, identityId: state.identityId },
      },
    });
    const oldFlag =
      !stored && source.kind === "legacy" && identity.legacyUserId
        ? await tx.scoutReport.count({
            where: {
              uuid: source.uuid,
              flaggedBy: { some: { id: identity.legacyUserId } },
            },
          })
        : 0;
    return {
      data: {
        reportId,
        isFlagged: stored?.isFlagged ?? oldFlag !== 0,
        revision: String(stored?.revision ?? 0),
      },
      generatedAt: (stored?.updatedAt ?? identity.createdAt).toISOString(),
      version: stored?.revision ?? 0,
    };
  }

  async function note(tx: Transaction, source: Source, reportId: string) {
    const corrected = await tx.appReportNoteCorrection.findFirst({
      where: { reportId },
      orderBy: { revision: "desc" },
    });
    const revision = corrected
      ? String(corrected.revision)
      : noteRevision(source.notes, source.submittedAt);
    const data = {
      reportId,
      text: corrected?.text ?? source.notes,
      revision,
      originalSubmittedAt: (
        corrected?.originalSubmittedAt ?? source.submittedAt
      ).toISOString(),
      correctedAt: corrected?.createdAt.toISOString() ?? null,
      correctedBy:
        source.own && corrected
          ? { displayName: corrected.actorDisplayName }
          : null,
      canEdit: source.canEdit,
    } satisfies Static<typeof ReportNotes>;
    return {
      data,
      generatedAt: data.correctedAt ?? data.originalSubmittedAt,
      version: corrected?.revision ?? 0,
      originalText: corrected?.originalText ?? source.notes,
    };
  }

  async function mutationEvent(
    tx: Transaction,
    state: Authorization,
    operationId: "reports.flag.set" | "reports.notes.update",
    reportId: string,
    revision: number,
  ) {
    const workspaceId = state.workspace!.id;
    await tx.appAudit.create({
      data: {
        actorId: state.identityId,
        workspaceId,
        operationId,
        resourceId: reportId,
        revision,
      },
    });
    await tx.appOutbox.create({
      data: {
        aggregateId:
          operationId === "reports.flag.set"
            ? reportId + ":" + state.identityId
            : reportId,
        revision,
        eventType:
          operationId === "reports.flag.set"
            ? "report.flag.changed"
            : "report.note.corrected",
        payload: {
          reportId,
          workspaceId,
          ...(operationId === "reports.flag.set"
            ? { identityId: state.identityId }
            : {}),
        },
      },
    });
  }

  return [
    {
      operationId: "reports.detail",
      authentication: "session",
      validator: true,
      minimumRevision: true,
      async handle(context) {
        const state = session(context);
        const reportId = context.params.reportId;
        return transaction(db, async (tx) => {
          await authorizer.lockCurrent(tx, state);
          const source = await visibleReport(tx, state, reportId);
          const [overview, latestFlag, latestNotes] = await Promise.all([
            projectReport(tx, source, context, async (matchContext, key) => {
              const schedule = await createEventScheduleService(
                db,
                authorizer,
                preferences,
                revisionKey,
                [key],
                tx,
              )(state, { eventId: matchContext.params.eventId });
              return schedule.data as OperationOutput<"events.matches">;
            }),
            flag(tx, state, source, reportId),
            note(tx, source, reportId),
          ]);
          const minimum = context.request.headers.get("x-lovat-min-revision");
          if (minimum) {
            const flagScope = result(
              latestFlag,
              context,
              state,
              "flag",
            ).dataRevision.split(".")[0];
            if (minimum.split(".")[0] === flagScope)
              result(latestFlag, context, state, "flag", true);
            else result(latestNotes, context, state, "notes", true);
          }
          const makeTag = <
            T extends { data: unknown; generatedAt: string; version: number },
          >(
            annotation: T,
            kind: "notes" | "flag",
          ) => {
            const canonicalState = result(annotation, context, state, kind);
            return etag(
              representation(
                canonicalState.data,
                canonicalState.generatedAt,
                canonicalState.dataRevision,
              ),
            );
          };
          const data: OperationOutput<"reports.detail"> = {
            ...overview,
            notes: {
              ...latestNotes.data,
              resourceEtag: makeTag(latestNotes, "notes"),
            },
            flag: {
              ...latestFlag.data,
              resourceEtag: makeTag(latestFlag, "flag"),
            },
            capabilities: { canFlag: true, canEditNotes: source.canEdit },
          };
          return {
            data,
            generatedAt: [
              latestNotes.generatedAt,
              latestFlag.generatedAt,
              source.submittedAt.toISOString(),
            ]
              .sort()
              .at(-1),
            dataRevision: digest(canonical(data)),
          };
        });
      },
    },
    {
      operationId: "reports.flag.get",
      authentication: "session",
      validator: true,
      minimumRevision: true,
      async handle(context) {
        const state = session(context),
          reportId = context.params.reportId;
        return transaction(db, async (tx) => {
          await authorizer.lockCurrent(tx, state);
          const source = await visibleReport(tx, state, reportId);
          return result(
            await flag(tx, state, source, reportId),
            context,
            state,
            "flag",
            true,
          );
        });
      },
    },
    {
      operationId: "reports.flag.set",
      authentication: "session",
      validator: true,
      maxBodyBytes: 2048,
      async handle(context) {
        const state = session(context),
          reportId = context.params.reportId;
        const { isFlagged } =
          context.input as OperationInput<"reports.flag.set">;
        return transaction(db, async (tx) => {
          await authorizer.lockCurrent(tx, state);
          const source = await visibleReport(tx, state, reportId);
          const expected = precondition(context);
          await lock(tx, "report-flag:" + reportId + ":" + state.identityId);
          const entry = await receipt(
            tx,
            {
              principalId: state.identityId,
              workspaceId: state.workspace!.id,
              operationId: "reports.flag.set",
              key: context.key,
            },
            { reportId, isFlagged, expected },
          );
          if (entry.previous) {
            const previous = entry.previous.result;
            if (!Value.Check(FlagResult, previous))
              fail(503, "projection_unavailable");
            return {
              ...result(previous, context, state, "flag"),
              replayed: true,
            };
          }
          let current = await flag(tx, state, source, reportId);
          const projected = result(current, context, state, "flag");
          if (
            etag(
              representation(
                projected.data,
                projected.generatedAt,
                projected.dataRevision,
              ),
            ) !== expected
          )
            fail(412, "revision_conflict");
          if (current.data.isFlagged !== isFlagged) {
            await registerReportId(tx, reportId, source);
            const updated = await tx.appReportFlag.upsert({
              where: {
                reportId_identityId: { reportId, identityId: state.identityId },
              },
              create: { reportId, identityId: state.identityId, isFlagged },
              update: { isFlagged, revision: { increment: 1 } },
            });
            await mutationEvent(
              tx,
              state,
              "reports.flag.set",
              reportId,
              updated.revision,
            );
            current = {
              data: { reportId, isFlagged, revision: String(updated.revision) },
              generatedAt: updated.updatedAt.toISOString(),
              version: updated.revision,
            };
          }
          await entry.save(current);
          return result(current, context, state, "flag");
        });
      },
    },
    {
      operationId: "reports.notes.get",
      authentication: "session",
      validator: true,
      minimumRevision: true,
      async handle(context) {
        const state = session(context),
          reportId = context.params.reportId;
        return transaction(db, async (tx) => {
          await authorizer.lockCurrent(tx, state);
          const source = await visibleReport(tx, state, reportId);
          return result(
            await note(tx, source, reportId),
            context,
            state,
            "notes",
            true,
          );
        });
      },
    },
    {
      operationId: "reports.notes.update",
      authentication: "session",
      validator: true,
      maxBodyBytes: 131072,
      async handle(context) {
        const state = session(context),
          reportId = context.params.reportId;
        const text = normalizeNote(
          (context.input as OperationInput<"reports.notes.update">).text,
        );
        return transaction(db, async (tx) => {
          await authorizer.lockCurrent(tx, state);
          const source = await visibleReport(tx, state, reportId);
          if (!source.canEdit) fail(403, "permission_denied");
          if (
            [...text].length > 10000 ||
            /[\p{Cc}\p{Cs}]/u.test(text.replace(/[\n\t]/g, ""))
          )
            fail(422, "invalid_note");
          const expected = precondition(context);
          await lock(tx, "report-note:" + reportId);
          const entry = await receipt(
            tx,
            {
              principalId: state.identityId,
              workspaceId: state.workspace!.id,
              operationId: "reports.notes.update",
              key: context.key,
            },
            { reportId, text, expected },
          );
          if (entry.previous) {
            const previous = entry.previous.result;
            if (!Value.Check(NotesResult, previous))
              fail(503, "projection_unavailable");
            return {
              ...result(previous, context, state, "notes"),
              replayed: true,
            };
          }
          let current = await note(tx, source, reportId);
          const projected = result(current, context, state, "notes");
          if (
            etag(
              representation(
                projected.data,
                projected.generatedAt,
                projected.dataRevision,
              ),
            ) !== expected
          )
            fail(412, "revision_conflict");
          if (normalizeNote(current.data.text) !== text) {
            await registerReportId(tx, reportId, source);
            const revision = current.version + 1;
            await tx.appReportNoteCorrection.create({
              data: {
                reportId,
                revision,
                baseRevision: current.data.revision,
                actorId: state.identityId,
                actorDisplayName: state.user.displayName,
                originalText: current.originalText,
                originalSubmittedAt: new Date(current.data.originalSubmittedAt),
                text,
              },
            });
            await mutationEvent(
              tx,
              state,
              "reports.notes.update",
              reportId,
              revision,
            );
            current = await note(tx, source, reportId);
          }
          const { data, generatedAt, version } = current;
          await entry.save({ data, generatedAt, version });
          return result(current, context, state, "notes");
        });
      },
    },
  ];
}
