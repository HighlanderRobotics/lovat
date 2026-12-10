import {
  Envelope,
  Id,
  operations,
  type OperationDefinition,
  type OperationId,
  type OperationInput,
  type OperationOutput,
} from "@lovat/contracts";
import { Value } from "@sinclair/typebox/value";
import type { Static, TSchema } from "@sinclair/typebox";
import { ApiClientError } from "./errors.js";

type Operation<K extends OperationId> = (typeof operations)[K];
type PathKeys<P extends string> =
  P extends `${string}{${infer Key}}${infer Rest}`
    ? Key | PathKeys<Rest>
    : never;
type RequestPart<K extends OperationId> = [OperationInput<K>] extends [never]
  ? { body?: never }
  : { body: OperationInput<K> };
type PathPart<K extends OperationId> = [
  PathKeys<Operation<K>["path"]>,
] extends [never]
  ? { params?: never }
  : { params: Record<PathKeys<Operation<K>["path"]>, string> };

type QueryField = { name: string; schema: TSchema; required?: boolean };
type QueryFields<K extends OperationId> =
  Operation<K> extends {
    http: { query: readonly (infer Q extends QueryField)[] };
  }
    ? Q
    : never;
type RequiredFields<Q> = Extract<Q, { required: true }>;
type QueryValues<Q extends QueryField> = {
  [Field in RequiredFields<Q> as Field["name"]]: Static<Field["schema"]>;
} & {
  [Field in Exclude<Q, RequiredFields<Q>> as Field["name"]]?: Static<
    Field["schema"]
  >;
};
type QueryPart<K extends OperationId> = [QueryFields<K>] extends [never]
  ? { query?: never }
  : [RequiredFields<QueryFields<K>>] extends [never]
    ? { query?: QueryValues<QueryFields<K>> }
    : { query: QueryValues<QueryFields<K>> };
type ConditionalPart<K extends OperationId> =
  Operation<K> extends { http: { ifMatch: true } }
    ? { ifMatch: string; ifNoneMatch?: never }
    : Operation<K> extends { http: { conditional: true } }
      ? { ifMatch?: never; ifNoneMatch?: string }
      : { ifMatch?: never; ifNoneMatch?: never };
type IdempotencyPart<K extends OperationId> =
  Operation<K> extends
    | { method: "GET" }
    | { http: { idempotency: false } | { authentication: "anonymous" } }
    ? { idempotencyKey?: never }
    : { idempotencyKey: string };
type RevisionPart<K extends OperationId> =
  Operation<K> extends { http: { minimumRevision: true } }
    ? { minimumRevision?: string }
    : { minimumRevision?: never };

export type RequestOptions<K extends OperationId> = RequestPart<K> &
  PathPart<K> &
  QueryPart<K> &
  ConditionalPart<K> &
  IdempotencyPart<K> &
  RevisionPart<K> & { signal?: AbortSignal };

type ApiEnvelope<K extends OperationId> = {
  data: OperationOutput<K>;
  meta: { schemaVersion: 2; generatedAt: string; dataRevision?: string };
};
type ResponseMetadata = {
  etag: string | null;
  requestId: string | null;
  location: string | null;
  replayed: boolean;
};
export type ApiResponse<K extends OperationId> = ResponseMetadata &
  (
    | {
        status: Exclude<Operation<K>["statuses"][number], 204>;
        ok: true;
        body: ApiEnvelope<K>;
      }
    | (204 extends Operation<K>["statuses"][number]
        ? { status: 204; ok: true; body: null }
        : never)
    | (Operation<K> extends { http: { conditional: true } }
        ? { status: 304; ok: false; body: null }
        : never)
  );

export type RequestOperation = <K extends OperationId>(
  operation: K,
  options: RequestOptions<K>,
) => Promise<ApiResponse<K>>;
type Authenticator = (
  auth: "proof" | "session",
  signal: AbortSignal,
) =>
  | { accessToken: string; session?: string }
  | Promise<{ accessToken: string; session?: string }>;
export type ClientOptions = {
  baseUrl: string | URL;
  authenticate?: Authenticator;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

type RuntimeRequest = {
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: unknown;
  idempotencyKey?: string;
  ifMatch?: string;
  ifNoneMatch?: string;
  minimumRevision?: string;
  signal?: AbortSignal;
};

export function createTransport(config: ClientOptions): RequestOperation {
  const base = new URL(config.baseUrl);
  if (
    !["https:", "http:"].includes(base.protocol) ||
    base.username ||
    base.password
  )
    throw new TypeError("Invalid Lovat API base URL");
  const timeoutMs = config.timeoutMs ?? 15_000;
  if (
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 2_147_483_647
  )
    throw new TypeError("Invalid Lovat API timeout");
  const fetcher = config.fetch ?? globalThis.fetch;

  return async <K extends OperationId>(id: K, input: RequestOptions<K>) => {
    const operation: OperationDefinition = operations[id];
    const request = input as RuntimeRequest;
    const http = operation.http ?? {};
    const auth = http.authentication ?? "session";
    const signal = AbortSignal.any([
      AbortSignal.timeout(timeoutMs),
      ...(request.signal ? [request.signal] : []),
    ]);
    signal.throwIfAborted();
    const path = operation.path.replace(/\{([^}]+)\}/g, (_, key: string) => {
      const value = request.params?.[key];
      if (!Value.Check(Id, value) || value === "." || value === "..")
        throw new TypeError("Invalid path parameter " + key);
      return encodeURIComponent(value);
    });
    const url = new URL(path, base);
    for (const field of http.query ?? []) {
      const value = request.query?.[field.name];
      if (value === undefined && !field.required) continue;
      if (
        !Value.Check(field.schema, value) ||
        (Array.isArray(field.schema.enum) && !field.schema.enum.includes(value))
      )
        throw new TypeError("Invalid query parameter " + field.name);
      for (const item of Array.isArray(value) ? value : [value])
        url.searchParams.append(field.name, String(item));
    }

    const headers = new Headers({
      Accept: "application/json, application/problem+json",
    });
    if (
      http.idempotency ??
      (operation.method !== "GET" && auth !== "anonymous")
    ) {
      if (
        !request.idempotencyKey ||
        !/^[A-Za-z0-9_-]{16,128}$/.test(request.idempotencyKey)
      )
        throw new TypeError("An idempotency key is required");
      headers.set("Idempotency-Key", request.idempotencyKey);
    }
    if (http.ifMatch) {
      if (!request.ifMatch) throw new TypeError("If-Match is required");
      headers.set("If-Match", request.ifMatch);
    }
    if (http.conditional && request.ifNoneMatch)
      headers.set("If-None-Match", request.ifNoneMatch);
    if (http.minimumRevision && request.minimumRevision)
      headers.set("X-Lovat-Min-Revision", request.minimumRevision);

    let body: string | undefined;
    if (operation.input) {
      if (!Value.Check(operation.input, request.body))
        throw new TypeError("Invalid Lovat API request body");
      headers.set("Content-Type", "application/json");
      body = JSON.stringify(request.body);
    }
    if (auth !== "anonymous") {
      const credentials = await config.authenticate?.(auth, signal);
      signal.throwIfAborted();
      if (
        !credentials?.accessToken ||
        (auth === "session" && !credentials.session)
      )
        throw new TypeError("Missing Lovat API credentials");
      headers.set("Authorization", "Bearer " + credentials.accessToken);
      if (auth === "session")
        headers.set("X-Lovat-Session", credentials.session!);
    }
    const response = await fetcher(url, {
      method: operation.method,
      headers,
      body,
      signal,
      redirect: "error",
      credentials: "omit",
    });
    const metadata = {
      status: response.status,
      etag: response.headers.get("etag"),
      requestId: response.headers.get("x-request-id"),
      location: response.headers.get("location"),
      replayed: response.headers.get("idempotency-replayed") === "true",
    };
    if (http.conditional && response.status === 304)
      return { ...metadata, ok: false, body: null } as ApiResponse<K>;

    if (response.status === 204 && operation.statuses.includes(204))
      return {
        ...metadata,
        status: 204,
        ok: true,
        body: null,
      } as ApiResponse<K>;

    const data: unknown = await response.json().catch((error: unknown) => {
      signal.throwIfAborted();
      if (error instanceof SyntaxError) return undefined;
      throw error;
    });
    if (
      !operation.statuses.includes(response.status) ||
      !Value.Check(Envelope(operation.output), data)
    )
      throw new ApiClientError(response.status, metadata.requestId, data);
    return { ...metadata, ok: true, body: data } as ApiResponse<K>;
  };
}
