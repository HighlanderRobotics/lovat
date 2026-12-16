import { readFileSync, writeFileSync } from "node:fs";
import { operations, Envelope, Problem } from "../dist/index.js";

const paths = {};
for (const [operationId, op] of Object.entries(operations)) {
  const parameters = [...op.path.matchAll(/\{([^}]+)\}/g)].map((match) => ({
    name: match[1],
    in: "path",
    required: true,
    schema: { type: "string", minLength: 1, maxLength: 128 },
  }));
  const http = op.http ?? {};
  const authentication = http.authentication ?? "session";
  const header = (name, required = false, bounds = {}) => ({
    name,
    in: "header",
    ...(required && { required }),
    schema: { type: "string", ...bounds },
  });
  if (authentication !== "anonymous")
    parameters.push(header("Authorization", true));
  if (authentication === "session")
    parameters.push(header("X-Lovat-Session", true));
  if (
    http.idempotency ??
    (op.method !== "GET" && authentication !== "anonymous")
  ) {
    parameters.push(
      header("Idempotency-Key", true, { minLength: 16, maxLength: 128 }),
    );
  }
  if (http.ifMatch) parameters.push(header("If-Match", true));
  if (http.conditional) parameters.push(header("If-None-Match"));
  if (http.minimumRevision) parameters.push(header("X-Lovat-Min-Revision"));
  for (const query of http.query ?? []) {
    parameters.push({ ...query, in: "query" });
  }
  const responses = Object.fromEntries(
    op.statuses.map((status) => [
      status,
      {
        description: "Success",
        ...(status === 204
          ? {}
          : {
              content: { "application/json": { schema: Envelope(op.output) } },
            }),
      },
    ]),
  );
  responses.default = {
    description: "Problem",
    content: { "application/problem+json": { schema: Problem } },
  };
  if (http.conditional)
    responses[304] = { description: "Authorized unchanged representation" };
  paths[op.path] ??= {};
  const method = op.method.toLowerCase();
  if (paths[op.path][method])
    throw new Error(`Duplicate route ${op.method} ${op.path}`);
  paths[op.path][method] = {
    operationId,
    parameters,
    ...(op.input
      ? {
          requestBody: {
            required: true,
            content: { "application/json": { schema: op.input } },
          },
        }
      : {}),
    responses,
  };
}
const content =
  JSON.stringify(
    {
      openapi: "3.1.0",
      info: {
        title: "Lovat app API — implemented operations",
        version: "2.0.0",
      },
      paths,
    },
    null,
    2,
  ) + "\n";
const path = new URL("../openapi.json", import.meta.url);
if (process.argv.includes("--check")) {
  if (readFileSync(path, "utf8") !== content)
    throw new Error("OpenAPI is stale; run npm run build");
} else writeFileSync(path, content);
