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
  async function pending(
    key: string,
    assertScope: () => void,
  ): Promise<Pending[]> {
    assertScope();
    const keys = (await storage.getAllKeys()).filter((k) =>
      k.startsWith(prefix(key)),
    );
    const rows = await Promise.all(keys.map((k) => storage.getItem(k)));
    assertScope();
    return rows
      .filter((row): row is string => row !== null)
      .map((row) => JSON.parse(row));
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
    send: (item: Pending) => Promise<Response>,
  ) {
    return serial(async () => {
      for (const item of await pending(key, assertScope)) {
        assertScope();
        let response: Response;
        try {
          response = await send(item);
        } catch {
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
      return pending(key, assertScope);
    });
  }
  return { pending, enqueue, flush };
}
