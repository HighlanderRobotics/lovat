import { TypeCompiler } from "@sinclair/typebox/compiler";
import type { TSchema, Static } from "@sinclair/typebox";
import { digest, hmac, canonical, equal } from "./crypto.js";
import { fail } from "./problem.js";

export const etag = (value: unknown) => `"${digest(canonical(value))}"`;

export function representation<T>(
  data: T,
  generatedAt: string,
  dataRevision?: string,
) {
  return {
    data,
    meta: {
      schemaVersion: 2 as const,
      generatedAt,
      ...(dataRevision ? { dataRevision } : {}),
    },
  };
}

// Entity-tag grammar permits commas inside quoted opaque values. Parse the
// grammar instead of splitting headers on commas or accepting partial matches.
export function entityTags(
  header: string,
): { weak: boolean; value: string }[] | "*" {
  if (header.trim() === "*") return "*";
  const items: { weak: boolean; value: string }[] = [];
  let rest = header.trim();
  while (rest) {
    const match = /^(W\/)?"([\x21\x23-\x7e\x80-\xff]*)"[ \t]*(,|$)/.exec(rest);
    if (!match) fail(400, "invalid_validator");
    items.push({ weak: !!match[1], value: match[2] });
    rest = rest.slice(match[0].length).trimStart();
    if (match[3] === "," && !rest) fail(400, "invalid_validator");
  }
  if (!items.length) fail(400, "invalid_validator");
  return items;
}

export function matches(header: string | null, tag: string, strong = false) {
  if (!header) return false;
  const tags = entityTags(header);
  return (
    tags === "*" ||
    tags.some((entry) => (!strong || !entry.weak) && `"${entry.value}"` === tag)
  );
}

export function schema<T extends TSchema>(definition: T) {
  const compiled = TypeCompiler.Compile(definition);
  return (value: unknown): Static<T> => {
    if (!compiled.Check(value)) fail(400, "invalid_request");
    return value;
  };
}

export async function readJson(request: Request, maxBytes: number) {
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    fail(415, "unsupported_media_type");
  if (
    request.headers.has("content-encoding") &&
    request.headers.get("content-encoding") !== "identity"
  )
    fail(415, "unsupported_encoding");
  const declared = request.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > maxBytes))
    fail(413, "request_too_large");
  const reader = request.body?.getReader();
  if (!reader) fail(400, "invalid_request");
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    void reader.cancel();
  }, 2000);
  const cancel = () => {
    void reader.cancel();
  };
  request.signal.addEventListener("abort", cancel, { once: true });
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const part = await reader.read();
      if (timedOut) fail(504, "deadline_exceeded");
      if (request.signal.aborted) fail(499, "request_cancelled");
      if (part.done) break;
      size += part.value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        fail(413, "request_too_large");
      }
      chunks.push(part.value);
    }
    const text = Buffer.concat(chunks).toString("utf8");
    // Bound nesting before JSON.parse to avoid expensive pathological structures.
    let depth = 0;
    let quoted = false;
    let escaped = false;
    for (const char of text) {
      if (quoted) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') quoted = false;
      } else if (char === '"') quoted = true;
      else if (char === "{" || char === "[") {
        if (++depth > 32) fail(400, "invalid_request");
      } else if (char === "}" || char === "]") depth--;
    }
    try {
      return JSON.parse(text);
    } catch {
      return fail(400, "invalid_request");
    }
  } finally {
    clearTimeout(timeout);
    request.signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export function query(
  request: Request,
  allowed: readonly string[],
  limits: Readonly<Record<string, number>> = {},
  repeated: Record<string, string[]> = Object.create(null),
) {
  const url = new URL(request.url);
  const result: Record<string, string> = {};
  for (const [name, value] of url.searchParams) {
    if (Object.hasOwn(limits, name)) {
      const list = (repeated[name] ??= []);
      if (
        !value ||
        value.length > 128 ||
        list.includes(value) ||
        list.length >= limits[name]!
      )
        fail(400, "invalid_query");
      list.push(value);
      continue;
    }
    if (!allowed.includes(name) || name in result) fail(400, "invalid_request");
    result[name] = value;
  }
  return result;
}

export function cursorCodec(key: string) {
  return {
    encode(value: unknown) {
      const data = Buffer.from(canonical(value)).toString("base64url");
      return `${data}.${hmac(key, data)}`;
    },
    decode<T>(token: string): T {
      const [data, signature, extra] = token.split(".");
      if (
        extra ||
        !data ||
        !signature ||
        token.length > 2048 ||
        !equal(signature, hmac(key, data))
      )
        fail(400, "invalid_cursor");
      try {
        return JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
      } catch {
        return fail(400, "invalid_cursor");
      }
    },
  };
}
