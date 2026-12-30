import AsyncStorage from "@react-native-async-storage/async-storage";
import { get, post, useUrlPrefix } from "../lovatAPI/lovatAPI";
import { useScouterStore, useTeamStore } from "../storage/userStores";
import { cacheKey, catalogSchema, type Pending } from "./model";
import { fileQueueStorage } from "./fileQueueStorage";
import { syncForm } from "./sync";
import { createFormQueue } from "./queue";

export function scope() {
  const { number, code } = useTeamStore.getState();
  const scout = useScouterStore.getState().value?.uuid;
  const origin = useUrlPrefix.getState().getUrlPrefix();
  return number && code && scout ? { team: number, code, scout, origin } : null;
}
export type Scope = NonNullable<ReturnType<typeof scope>>;
export function assertScope(value: Scope) {
  const active = scope();
  if (
    !active ||
    cacheKey(active) !== cacheKey(value) ||
    active.code !== value.code
  )
    throw new Error("Scouting account changed.");
}
export async function loadCatalog(value: Scope, event: string) {
  const key = cacheKey(value, event);
  const request = new AbortController();
  const timer = setTimeout(() => request.abort(), 5000);
  let denied = false;
  try {
    assertScope(value);
    const response = await get(
      "/collection/forms?tournament=" + encodeURIComponent(event),
      { signal: request.signal },
    );
    assertScope(value);
    if (
      response.status === 401 ||
      response.status === 403 ||
      response.status === 404
    ) {
      denied = true;
      await AsyncStorage.removeItem(key);
    }
    if (!response.ok) throw new Error("Unable to load forms.");
    const catalog = catalogSchema.parse(await response.json());
    assertScope(value);
    await AsyncStorage.setItem(key, JSON.stringify(catalog)).catch(() => {});
    assertScope(value);
    return { catalog, offline: false };
  } catch (error) {
    assertScope(value);
    if (denied) throw error;
    const raw = await AsyncStorage.getItem(key);
    if (!raw) throw error;
    assertScope(value);
    return { catalog: catalogSchema.parse(JSON.parse(raw)), offline: true };
  } finally {
    clearTimeout(timer);
  }
}
const queue = createFormQueue(fileQueueStorage);
export function pending(value: Scope) {
  return queue.pending(cacheKey(value), () => assertScope(value));
}
export function enqueue(value: Scope, item: Pending) {
  return queue.enqueue(cacheKey(value), item, () => assertScope(value));
}
export function flush(value: Scope) {
  return queue.flush(
    cacheKey(value),
    () => assertScope(value),
    async (item, checkpoint) => {
      const send = async (path: string, body: unknown) => {
        assertScope(value);
        const request = new AbortController();
        const timer = setTimeout(() => request.abort(), 15000);
        try {
          return await post(
            path,
            body,
            { "X-Team-Code": value.code, "X-Scouter-UUID": value.scout },
            value.origin,
            request.signal,
          );
        } finally {
          clearTimeout(timer);
        }
      };
      const path = "/collection/forms/" + encodeURIComponent(item.formId);
      return syncForm(
        item,
        () => assertScope(value),
        (body) => send(path + "/photos", body),
        (body) => send(path + "/responses", body),
        checkpoint,
      );
    },
  );
}
