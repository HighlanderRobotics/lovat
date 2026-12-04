import {
  operations,
  Envelope,
  Problem,
  type OperationId,
  type OperationInput,
  type OperationOutput,
} from "@lovat/contracts";
import { Value } from "@sinclair/typebox/value";

export class ApiProblem extends Error {
  constructor(
    public problem: Problem,
    public retryAfter: string | null,
  ) {
    super(problem.detail);
  }
}
export type RequestOptions<K extends OperationId> = {
  params?: Record<string, string>;
  query?: Record<string, string | number | readonly string[]>;
  signal?: AbortSignal;
  etag?: string;
  ifMatch?: string;
  minimumRevision?: string;
  idempotencyKey?: string;
} & (OperationInput<K> extends never
  ? { body?: never }
  : { body: OperationInput<K> });
export type Result<K extends OperationId> =
  | {
      status: 200 | 201;
      data: OperationOutput<K>;
      meta: { schemaVersion: 2; generatedAt: string; dataRevision?: string };
      etag: string | null;
      replayed: boolean;
    }
  | { status: 304; etag: string };

export function createTransport(config: {
  baseUrl: string;
  fetch?: typeof fetch;
  credentials: () => Promise<{
    accessToken: string;
    sessionToken?: string;
  } | null>;
}) {
  const base = new URL(config.baseUrl);
  if (
    base.protocol !== "https:" &&
    !(
      base.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(base.hostname)
    )
  )
    throw new Error("API URL must use HTTPS");
  const transport = config.fetch ?? fetch;
  return async function request<K extends OperationId>(
    id: K,
    options: RequestOptions<K>,
  ): Promise<Result<K>> {
    const op = operations[id];
    if ("input" in op && !Value.Check(op.input, options.body))
      throw new Error("Invalid request contract");
    let path: string = op.path;
    for (const name of [...path.matchAll(/\{([^}]+)\}/g)].map(
      (match) => match[1],
    )) {
      const value = options.params?.[name];
      if (!value || value.length > 128)
        throw new Error(`Missing or invalid path parameter: ${name}`);
      path = path.replace(`{${name}}`, encodeURIComponent(value));
    }
    const url = new URL(path, base);
    for (const [key, value] of Object.entries(options.query ?? {}))
      for (const item of Array.isArray(value) ? value : [value])
        url.searchParams.append(key, String(item));
    const headers = new Headers({ Accept: "application/json" });
    const credentials = await config.credentials();
    if (id !== "auth.createChallenge") {
      if (!credentials) throw new Error("Authentication required");
      headers.set("Authorization", `Bearer ${credentials.accessToken}`);
      if (id !== "auth.registerSession") {
        if (!credentials.sessionToken)
          throw new Error("Session binding required");
        headers.set("X-Lovat-Session", credentials.sessionToken);
      }
    }
    if (op.method !== "GET" && id !== "auth.createChallenge") {
      if (!options.idempotencyKey) throw new Error("Idempotency key required");
      headers.set("Idempotency-Key", options.idempotencyKey);
    }
    if (options.etag) headers.set("If-None-Match", options.etag);
    if (options.ifMatch) headers.set("If-Match", options.ifMatch);
    if (options.minimumRevision)
      headers.set("X-Lovat-Min-Revision", options.minimumRevision);
    if (options.body !== undefined)
      headers.set("Content-Type", "application/json");
    const response = await transport(url, {
      method: op.method,
      headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
    });
    if (response.status === 304) {
      const tag = response.headers.get("etag");
      if (!options.etag || !tag)
        throw new Error("Invalid conditional response");
      return { status: 304, etag: tag };
    }
    // Read incrementally so a malformed upstream cannot allocate an unbounded body.
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Missing response body");
    let size = 0;
    const chunks: Uint8Array[] = [];
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > 2 * 1024 * 1024) {
          await reader.cancel();
          throw new Error("Response too large");
        }
        chunks.push(part.value);
      }
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const body: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    );
    if (!response.ok) {
      if (!Value.Check(Problem, body))
        throw new Error("Invalid problem contract");
      throw new ApiProblem(body, response.headers.get("retry-after"));
    }
    if (
      !(op.statuses as readonly number[]).includes(response.status) ||
      !Value.Check(Envelope(op.output), body)
    )
      throw new Error("Invalid success contract");
    const envelope = body as {
      data: OperationOutput<K>;
      meta: { schemaVersion: 2; generatedAt: string; dataRevision?: string };
    };
    return {
      status: response.status as 200 | 201,
      ...envelope,
      etag: response.headers.get("etag"),
      replayed: response.headers.get("idempotency-replayed") === "true",
    };
  };
}
