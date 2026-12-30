type KV = {
  getAllKeys(): Promise<readonly string[]>;
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
  removeItem(key: string): Promise<unknown>;
};
type Files = {
  read(key: string, generation: "a" | "b"): Promise<string>;
  write(key: string, generation: "a" | "b", raw: string): Promise<void>;
  remove(key: string, generation: "a" | "b"): Promise<void>;
};
const suffix = ":file-pointer";
export function createJournalStorage(kv: KV, files: Files) {
  const pointer = (key: string) => key + suffix;
  return {
    async getAllKeys() {
      return [
        ...new Set(
          (await kv.getAllKeys()).map((k) =>
            k.endsWith(suffix) ? k.slice(0, -suffix.length) : k,
          ),
        ),
      ];
    },
    async getItem(key: string) {
      const current = await kv.getItem(pointer(key));
      if (current === "a" || current === "b") return files.read(key, current);
      const legacy = await kv.getItem(key);
      // Old inline submissions must retain their original request format to
      // recognize server receipts created before upgrading the app.
      return legacy && key.includes(":pending:")
        ? JSON.stringify({ ...JSON.parse(legacy), legacy: true })
        : legacy;
    },
    async setItem(key: string, raw: string) {
      const current = await kv.getItem(pointer(key));
      const next = current === "a" ? "b" : "a";
      await files.write(key, next, raw);
      await kv.setItem(pointer(key), next);
      await kv.removeItem(key).catch(() => {});
      if (current === "a" || current === "b")
        await files.remove(key, current).catch(() => {});
    },
    async removeItem(key: string) {
      await kv.removeItem(key);
      await kv.removeItem(pointer(key));
      for (const generation of ["a", "b"] as const)
        await files.remove(key, generation).catch(() => {});
    },
  };
}
