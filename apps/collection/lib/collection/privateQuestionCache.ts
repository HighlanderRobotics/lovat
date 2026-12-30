import { z } from "zod";
import type { PrivateAnswers } from "../models/ScoutReportMeta";

const definitionSchema = z
  .object({
    revision: z.string().uuid(),
    questions: z
      .array(
        z.object({
          id: z.string(),
          kind: z.enum([
            "Rating",
            "Single select",
            "Multiple Select",
            "Short Answer Text",
          ]),
          title: z.string(),
          hint: z.string(),
          required: z.boolean(),
          minimum: z.number(),
          maximum: z.number(),
          options: z.array(
            z.object({
              id: z.string(),
              label: z.string(),
              hint: z.string(),
            }),
          ),
        }),
      )
      .max(5),
  })
  .nullable();
export type Definition = NonNullable<z.infer<typeof definitionSchema>>;
export type Question = Definition["questions"][number];

export function complete(
  definition: Definition,
  answers: PrivateAnswers["answers"],
) {
  if (
    Object.keys(answers).some(
      (id) => !definition.questions.some((q) => q.id === id),
    )
  )
    return false;
  return definition.questions.every((q) => {
    const a = answers[q.id];
    if (a === undefined) return !q.required;
    if (q.kind === "Short Answer Text")
      return typeof a === "string" && (!q.required || !!a.trim());
    if (q.kind === "Rating")
      return (
        typeof a === "number" &&
        Number.isInteger(a) &&
        a >= q.minimum &&
        a <= q.maximum
      );
    if (q.kind === "Single select")
      return (
        typeof a === "string" && q.options.some((option) => option.id === a)
      );
    if (q.kind === "Multiple Select")
      return (
        Array.isArray(a) &&
        a.length >= Math.max(q.minimum, q.required ? 1 : 0) &&
        a.length <= q.maximum &&
        new Set(a).size === a.length &&
        a.every((id) => q.options.some((option) => option.id === id))
      );
    return false;
  });
}

type Dependencies = {
  team: () => { number: number | null; code: string };
  origin: () => string;
  fetchQuestions: (signal: AbortSignal) => Promise<Response>;
  storage: {
    getItem: (key: string) => Promise<string | null>;
    setItem: (key: string, value: string) => Promise<unknown>;
    removeItem: (key: string) => Promise<unknown>;
  };
  timeoutMs?: number;
};

// Explicit dependencies let the same cache implementation be exercised on Node
// with simulated disconnects, persistence failures and team changes.
export async function loadPrivateQuestionsFrom(
  deps: Dependencies,
  owner: number,
  signal: AbortSignal,
) {
  const team = deps.team();
  const origin = deps.origin();
  if (team.number !== owner || !team.code)
    throw new Error("Switch to the original scouting team.");
  const cache = "post-match-questions:" + origin + ":" + owner;
  const assertTeam = () => {
    const active = deps.team();
    if (
      signal.aborted ||
      active.number !== owner ||
      active.code !== team.code ||
      deps.origin() !== origin
    )
      throw new Error("Team changed.");
  };
  assertTeam();
  const request = new AbortController();
  const cancel = () => request.abort();
  signal.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(cancel, deps.timeoutMs ?? 5000);
  let rejected = false;
  try {
    const result = await deps.fetchQuestions(request.signal);
    assertTeam();
    if (!result.ok) {
      if (result.status === 401 || result.status === 403) {
        rejected = true;
        await deps.storage.removeItem(cache);
        throw new Error("Team authorization expired.");
      }
      throw new Error("Could not load team questions.");
    }
    const definition = definitionSchema.parse(await result.json());
    assertTeam();
    // A write failure must not hide a valid response that was just downloaded.
    await deps.storage
      .setItem(cache, JSON.stringify(definition))
      .catch(() => {});
    assertTeam();
    return definition;
  } catch (error) {
    assertTeam();
    if (rejected) throw error;
    const stored = await deps.storage.getItem(cache);
    assertTeam();
    if (stored !== null) {
      try {
        return definitionSchema.parse(JSON.parse(stored));
      } catch {
        // A corrupt cache is not an empty definition. Preserve the original
        // network failure so Collection can warn and allow standard scouting.
      }
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
  }
}
