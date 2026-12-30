import { questionKinds, validAnswers } from "@lovat/forms";
import { z } from "zod";

const ids = z.record(z.string(), z.array(z.string()));
const question = z.object({
  id: z.string(),
  title: z.string(),
  hint: z.string(),
  required: z.boolean(),
  kind: z.enum(questionKinds),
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
  return validAnswers(form.questions, answers, "capture");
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
