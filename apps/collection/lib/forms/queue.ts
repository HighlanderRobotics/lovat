import type { Pending } from "./model";

type Storage = {
  getAllKeys: () => Promise<readonly string[]>;
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, raw: string) => Promise<unknown>;
  removeItem: (key: string) => Promise<unknown>;
};

// Use one record per submission, rather than a single growing JSON array.
// Android's AsyncStorage has per-row limits, particularly relevant to photos.
export function createFormQueue(storage: Storage) {
  let operations: Promise<unknown> = Promise.resolve();
  function serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = operations.then(fn, fn);
    operations = next.catch(() => {});
    return next;
  }
  const prefix = (key: string) => key + ":pending:";
  async function readPending(
    key: string,
    assertScope: () => void,
  ): Promise<Pending[]> {
    assertScope();
    const keys = (await storage.getAllKeys()).filter((k) =>
      k.startsWith(prefix(key)),
    );
    const rows: Pending[] = [];
    for (const k of keys) {
      assertScope();
      const row = await storage.getItem(k);
      assertScope();
      if (row !== null) rows.push(JSON.parse(row));
    }
    return rows;
  }
  function enqueue(key: string, item: Pending, assertScope: () => void) {
    return serial(async () => {
      assertScope();
      const path = prefix(key) + item.submission.id;
      const prior = await storage.getItem(path);
      assertScope();
      if (
        prior &&
        JSON.stringify(JSON.parse(prior).submission) !==
          JSON.stringify(item.submission)
      )
        throw new Error("Response ID already used.");
      if (!prior) await storage.setItem(path, JSON.stringify(item));
    });
  }
  function flush(
    key: string,
    assertScope: () => void,
    send: (
      item: Pending,
      checkpoint: (uploaded: Record<string, string>) => Promise<void>,
    ) => Promise<Response>,
  ) {
    return serial(async () => {
      assertScope();
      const keys = (await storage.getAllKeys()).filter((k) => k.startsWith(prefix(key)));
      for (const path of keys) {
        assertScope();
        const raw = await storage.getItem(path);
        assertScope();
        if (raw === null) continue;
        let item: Pending = JSON.parse(raw);
        let response: Response;
        try {
          response = await send(item, async (uploaded) => {
            assertScope();
            item = { ...item, uploaded };
            await storage.setItem(
              prefix(key) + item.submission.id,
              JSON.stringify(item),
            );
          });
        } catch {
          assertScope();
          break;
        }
        assertScope();
        if (response.status >= 500) break;
        if (!response.ok) {
          const error = await response.json().catch(() => null);
          assertScope();
          await storage.setItem(
            prefix(key) + item.submission.id,
            JSON.stringify({
              ...item,
              ...(error?.code === "PHOTO_MISSING" ? { uploaded: {} } : {}),
              error:
                error?.displayError ??
                error?.message ??
                "Server rejected this response (" + response.status + ").",
            }),
          );
          continue;
        }
        const ack = await response.json().catch(() => null);
        assertScope();
        if (ack?.id !== item.submission.id) continue;
        await storage.removeItem(prefix(key) + item.submission.id);
      }
      return readPending(key, assertScope);
    });
  }
  return {
    pending: (key: string, assertScope: () => void) =>
      serial(() => readPending(key, assertScope)),
    enqueue,
    flush,
  };
}
