import { z } from "zod";

const ids = z.record(z.string(), z.array(z.string()));
const question = z.object({
  id: z.string(),
  title: z.string(),
  hint: z.string(),
  required: z.boolean(),
  kind: z.enum([
    "Rating",
    "Photo",
    "Single select",
    "Multiple Select",
    "Short Answer Text",
  ]),
  minimum: z.number(),
  maximum: z.number(),
  maxPhotos: z.number(),
  options: z.array(
    z.object({ id: z.string(), label: z.string(), hint: z.string() }),
  ),
});
const form = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  revision: z.string().uuid(),
  version: z.number().int().positive(),
  target: z.enum(["team", "match", "alliance"]),
  questions: z.array(question),
  assignments: ids,
  shifts: z.array(
    z.object({
      start: z.number(),
      end: z.number(),
      level: z.enum(["qualification", "elimination"]),
      slots: ids,
    }),
  ),
});
export const catalogSchema = z.object({
  forms: z.array(form),
  teams: z.array(z.number().int().positive()),
});
export type Form = z.infer<typeof form>;
export type Catalog = z.infer<typeof catalogSchema>;
export type Answers = Record<string, string | number | string[] | null>;
export type Target = {
  team: number | null;
  match: string | null;
  alliance: "red" | "blue" | null;
};
export type Submission = Target & {
  id: string;
  revision: string;
  tournamentKey: string;
  answers: Answers;
};
export type Pending = {
  formId: string;
  name: string;
  submission: Submission;
  error?: string;
  legacy?: boolean;
  uploaded?: Record<string, string>;
};

export function complete(form: Form, answers: Answers) {
  if (
    Object.keys(answers).some((id) => !form.questions.some((q) => q.id === id))
  )
    return false;
  return form.questions.every((q) => {
    const a = answers[q.id];
    if (a == null) return !q.required;
    switch (q.kind) {
      case "Short Answer Text":
        return (
          typeof a === "string" &&
          a.length <= 10000 &&
          (!q.required || !!a.trim())
        );
      case "Rating":
        return (
          typeof a === "number" &&
          Number.isInteger(a) &&
          a >= q.minimum &&
          a <= q.maximum
        );
      case "Single select":
        return typeof a === "string" && q.options.some((o) => o.id === a);
      case "Multiple Select":
        return (
          Array.isArray(a) &&
          a.length >= Math.max(q.minimum, q.required ? 1 : 0) &&
          a.length <= q.maximum &&
          new Set(a).size === a.length &&
          a.every((id) => q.options.some((o) => o.id === id))
        );
      case "Photo":
        return (
          Array.isArray(a) &&
          a.length >= (q.required ? 1 : 0) &&
          a.length <= q.maxPhotos &&
          a.every(
            (p) =>
              p.length <= 900000 &&
              /^data:image\/jpeg;base64,[a-z\d+/]+={0,2}$/i.test(p),
          )
        );
    }
  });
}

export function cacheKey(
  scope: { origin: string; team: number; scout: string },
  event?: string,
) {
  return (
    "custom-forms:" +
    JSON.stringify([scope.origin, scope.team, scope.scout, event ?? null])
  );
}
