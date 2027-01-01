export const questionKinds = [
  "Rating",
  "Photo",
  "Single select",
  "Multiple Select",
  "Short Answer Text",
] as const;
export type QuestionKind = (typeof questionKinds)[number];
export type QuestionDraft = {
  kind: QuestionKind | "";
  title: string;
  hint: string;
  required: boolean;
  minimum: number;
  maximum: number;
  maxPhotos: number;
  options: { id: string; label: string; hint: string }[];
};
export type Answer = string | number | string[] | null;
export type Answers = Readonly<Record<string, Answer | undefined>>;
type Question = Omit<QuestionDraft, "maxPhotos"> & {
  id: string;
  maxPhotos?: number;
};
export type AnswerMode = "capture" | "submission" | "post-match";

function photoAllowed(photo: string, mode: AnswerMode) {
  if (photo.length > 900000) return false;
  if (mode === "capture")
    return /^data:image\/jpeg;base64,[a-z\d+/]+={0,2}$/i.test(photo);
  return (
    /^lovat-photo:forms\/\d+\/(?:[a-f0-9]{64}\/){4}\d+\/[a-f0-9]{64}$/i.test(
      photo,
    ) || /^data:image\/(jpeg|png|webp);base64,[a-z\d+/]+={0,2}$/i.test(photo)
  );
}

export function validAnswers(
  questions: readonly Question[],
  answers: Answers,
  mode: AnswerMode,
): boolean {
  if (Object.keys(answers).some((id) => !questions.some((q) => q.id === id)))
    return false;
  return questions.every((q) => {
    if (mode === "post-match" && q.kind === "Photo") return false;
    const answer = answers[q.id];
    if (answer === undefined || (answer === null && mode !== "post-match"))
      return !q.required;
    switch (q.kind) {
      case "Short Answer Text":
        return (
          typeof answer === "string" &&
          answer.length <= 10000 &&
          (!q.required || !!answer.trim())
        );
      case "Rating":
        return (
          typeof answer === "number" &&
          Number.isInteger(answer) &&
          answer >= q.minimum &&
          answer <= q.maximum
        );
      case "Single select":
        return (
          typeof answer === "string" && q.options.some((o) => o.id === answer)
        );
      case "Multiple Select":
        return (
          Array.isArray(answer) &&
          answer.length >= Math.max(q.required ? 1 : 0, q.minimum) &&
          answer.length <= q.maximum &&
          new Set(answer).size === answer.length &&
          answer.every((id) => q.options.some((o) => o.id === id))
        );
      case "Photo":
        return (
          Array.isArray(answer) &&
          answer.length >= (q.required ? 1 : 0) &&
          answer.length <= (q.maxPhotos ?? 0) &&
          answer.every(
            (photo) => typeof photo === "string" && photoAllowed(photo, mode),
          )
        );
      default:
        return false;
    }
  });
}

/** Shared builder errors. Server schema limits and authorization are independently enforced. */
export function validateQuestion(
  draft: QuestionDraft,
  options: { nonnegativeRatings?: boolean } = {},
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!draft.kind) errors.kind = "Choose a question type.";
  if (!draft.title.trim()) errors.title = "Enter a question title.";
  if (
    draft.kind === "Rating" &&
    (!Number.isInteger(draft.minimum) ||
      !Number.isInteger(draft.maximum) ||
      draft.minimum < (options.nonnegativeRatings ? 0 : -1000) ||
      draft.maximum > 1000 ||
      draft.maximum <= draft.minimum ||
      draft.maximum - draft.minimum > 100)
  )
    errors.range = options.nonnegativeRatings
      ? "Enter a rating range starting at zero or higher, with a higher maximum and at most 100 steps."
      : "Enter a valid rating range with at most 100 steps.";
  if (
    draft.kind === "Photo" &&
    (!Number.isInteger(draft.maxPhotos) ||
      draft.maxPhotos < 1 ||
      draft.maxPhotos > 10)
  )
    errors.maxPhotos = "Choose between 1 and 10 photos.";
  if (draft.kind === "Single select" || draft.kind === "Multiple Select") {
    if (draft.options.length < 2) errors.options = "Add at least two options.";
    if (draft.options.length > 50)
      errors.options = "Choose at most 50 options.";
    for (const option of draft.options)
      if (!option.label.trim())
        errors["option:" + option.id] = "Enter an option label.";
    if (
      new Set(draft.options.map((o) => o.id)).size !== draft.options.length ||
      new Set(draft.options.map((o) => o.label.trim().toLowerCase())).size !==
        draft.options.length
    )
      errors.options = "Use a different label and identity for each option.";
    if (
      draft.kind === "Multiple Select" &&
      (!Number.isInteger(draft.minimum) ||
        !Number.isInteger(draft.maximum) ||
        draft.minimum < 0 ||
        draft.maximum < 1 ||
        draft.maximum < draft.minimum ||
        draft.maximum > draft.options.length)
    )
      errors.range = "Set selection limits within the available options.";
  }
  return errors;
}

export type Shift = {
  start: number;
  end: number;
  level: string;
  slots: Readonly<Record<string, readonly string[]>>;
};
export function validateShifts(
  shifts: readonly Shift[],
  target: string,
): string | null {
  const stations =
    target === "alliance"
      ? ["red", "blue"]
      : ["R1", "R2", "R3", "B1", "B2", "B3"];
  for (const shift of shifts) {
    if (
      !Number.isInteger(shift.start) ||
      !Number.isInteger(shift.end) ||
      shift.start < 1 ||
      shift.end < shift.start
    )
      return "Enter a valid inclusive match range.";
    const seen = new Set<string>();
    for (const station of stations)
      for (const person of shift.slots[station] ?? []) {
        if (seen.has(person))
          return "A scouter cannot cover two stations in the same shift.";
        seen.add(person);
      }
  }
  for (let i = 0; i < shifts.length; i++)
    for (let j = i + 1; j < shifts.length; j++)
      if (
        shifts[i].level === shifts[j].level &&
        shifts[i].start <= shifts[j].end &&
        shifts[j].start <= shifts[i].end
      )
        return "Shift ranges cannot overlap.";
  return null;
}

export { formResponseInEvent } from "./event-scope.js";
export * from "./custom-ratings.js";
