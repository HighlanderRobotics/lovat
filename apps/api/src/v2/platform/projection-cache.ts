import type { Redis } from "ioredis";
import { digest } from "./crypto.js";

const maxBytes = 512 * 1024;

/** Optional cache for projections whose complete input fingerprint is known. */
export class ProjectionCache {
  constructor(
    private redis: Pick<Redis, "get" | "set">,
    private namespace: string,
  ) {}

  async read<T>(
    version: string,
    fingerprint: string,
    valid: (value: unknown) => value is T,
    project: () => T,
  ): Promise<T> {
    const key = `${this.namespace}:projection:${version}:${digest(fingerprint)}`;
    try {
      const cached = await this.redis.get(key);
      if (cached && Buffer.byteLength(cached) <= maxBytes) {
        const value: unknown = JSON.parse(cached);
        if (valid(value)) return value;
      }
    } catch {
      // Authoritative input and validation take precedence over an optional hit.
    }
    const value = project();
    const serialized = JSON.stringify(value);
    if (Buffer.byteLength(serialized) <= maxBytes) {
      await this.redis
        .set(key, serialized, "EX", 270 + Math.floor(Math.random() * 61))
        .catch(() => undefined);
    }
    return value;
  }
}
