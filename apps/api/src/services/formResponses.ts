import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@lovat/db";
import {
  formResponseSchema,
  formSchema,
  type DashboardForm,
} from "@lovat/api/dashboard";
import { input } from "../http/router.js";
import { photoKey, storePhoto, type FormPhotoBucket } from "./formPhotos.js";

export const photoIndexId = (ref: string) =>
  createHash("sha256").update(ref).digest("hex");
export const responseKind = (formId: string) => "form-response:" + formId;
type DB = Pick<Prisma.TransactionClient, "dashboardResource">;
type Response = DashboardForm["responses"][number];
export function definition(form: DashboardForm): DashboardForm {
  return { ...form, responses: [] };
}
export async function responses(db: DB, owner: number, form: DashboardForm) {
  const rows = await db.dashboardResource.findMany({
    where: { teamNumber: owner, kind: responseKind(form.id), deleted: false },
    select: { payload: true },
    orderBy: { updatedAt: "asc" },
  });
  const byId = new Map(form.responses.map((r) => [r.id, r]));
  for (const row of rows) {
    const r = input(formResponseSchema, row.payload);
    byId.set(r.id, r);
  }
  return [...byId.values()].sort(
    (a, b) =>
      a.receivedAt.localeCompare(b.receivedAt) || a.id.localeCompare(b.id),
  );
}
export async function writeResponse(db: DB, owner: number, r: Response) {
  const key = { teamNumber: owner, kind: responseKind(r.formId), id: r.id };
  await db.dashboardResource.upsert({
    where: { teamNumber_kind_id: key },
    create: {
      ...key,
      ownerId: r.scouter,
      private: true,
      revision: randomUUID(),
      payload: r as Prisma.InputJsonValue,
    },
    update: { payload: r as Prisma.InputJsonValue },
  });
  for (const q of r.questions) {
    const a = r.answers[q.id];
    if (q.kind !== "Photo" || !Array.isArray(a)) continue;
    for (const ref of a)
      if (photoKey(ref)) {
        const indexKey = {
          teamNumber: owner,
          kind: "form-photo",
          id: photoIndexId(ref),
        };
        await db.dashboardResource.upsert({
          where: { teamNumber_kind_id: indexKey },
          create: {
            ...indexKey,
            ownerId: r.scouter,
            private: true,
            revision: randomUUID(),
            payload: { form: r.formId, response: r.id, ref },
          },
          update: {},
        });
      }
  }
}
export async function migrateResponsePhotos(
  bucket: FormPhotoBucket | undefined,
  owner: number,
  r: Response,
): Promise<Response> {
  const answers = { ...r.answers };
  for (const q of r.questions) {
    const answer = answers[q.id];
    if (q.kind !== "Photo" || !Array.isArray(answer)) continue;
    answers[q.id] = await Promise.all(
      answer.map((photo, index) =>
        photo.startsWith("data:image/")
          ? storePhoto(
              bucket,
              {
                owner,
                form: r.formId,
                scout: r.scouter,
                response: r.id,
                question: q.id,
                index,
              },
              photo,
            )
          : photo,
      ),
    );
  }
  return { ...r, answers };
}
export async function fullForm(db: DB, owner: number, payload: unknown) {
  const form = input(formSchema, payload);
  return { ...form, responses: await responses(db, owner, form) };
}
