import { z } from "zod";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { get, useUrlPrefix } from "../lovatAPI/lovatAPI";
import { useTeamStore } from "../storage/userStores";

import type { PrivateAnswers } from "../models/ScoutReportMeta";
const definitionSchema = z.object({
  revision: z.string().uuid(),
  questions: z.array(z.object({
    id: z.string(),
    kind: z.enum(["Rating", "Single select", "Multiple Select", "Short Answer Text"]),
    title: z.string(),
    hint: z.string(),
    required: z.boolean(),
    minimum: z.number(),
    maximum: z.number(),
    options: z.array(z.object({ id: z.string(), label: z.string(), hint: z.string() })),
  })).max(5),
}).nullable();
export type Definition = NonNullable<z.infer<typeof definitionSchema>>;
export type Question = Definition["questions"][number];

export function complete(definition: Definition, answers: PrivateAnswers["answers"]) {
  return definition.questions.every(q => {
    const a = answers[q.id];
    if (a === undefined) return !q.required;
    if (q.kind === "Short Answer Text") return typeof a === "string" && (!q.required || !!a.trim());
    if (q.kind === "Multiple Select") return Array.isArray(a) && a.length >= Math.max(q.minimum, q.required ? 1 : 0) && a.length <= q.maximum;
    return true;
  });
}

export async function loadPrivateQuestions(owner: number, signal: AbortSignal) {
  const team = useTeamStore.getState();
  const origin = useUrlPrefix.getState().getUrlPrefix();
  if (team.number !== owner || !team.code) throw new Error("Switch to the original scouting team.");
  // Scope offline definitions to both the original team and API environment.
  const cache = "post-match-questions:" + origin + ":" + owner;
  const assertTeam = () => {
    const active = useTeamStore.getState();
    if (signal.aborted || active.number !== owner || active.code !== team.code ||
      useUrlPrefix.getState().getUrlPrefix() !== origin) throw new Error("Team changed.");
  };
  const request = new AbortController();
  const cancel = () => request.abort();
  signal.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(cancel, 5000);
  let rejected = false;
  try {
    const result = await get("/collection/post-match-questions", { signal: request.signal });
    assertTeam();
    if (!result.ok) {
      if (result.status === 401 || result.status === 403) {
        rejected = true;
        await AsyncStorage.removeItem(cache);
        throw new Error("Team authorization expired.");
      }
      throw new Error("Could not load team questions.");
    }
    const definition = definitionSchema.parse(await result.json());
    assertTeam();
    await AsyncStorage.setItem(cache, JSON.stringify(definition));
    return definition;
  } catch (error) {
    assertTeam();
    if (rejected) throw error;
    const stored = await AsyncStorage.getItem(cache);
    assertTeam();
    if (stored !== null) return definitionSchema.parse(JSON.parse(stored));
    throw error;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
  }
}
