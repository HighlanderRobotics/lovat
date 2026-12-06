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
  if (operationId !== "auth.createChallenge")
    parameters.push({
      name: "Authorization",
      in: "header",
      required: true,
      schema: { type: "string" },
    });
  if (!["auth.createChallenge", "auth.registerSession"].includes(operationId))
    parameters.push({
      name: "X-Lovat-Session",
      in: "header",
      required: true,
      schema: { type: "string" },
    });
  if (op.method !== "GET" && operationId !== "auth.createChallenge")
    parameters.push({
      name: "Idempotency-Key",
      in: "header",
      required: true,
      schema: { type: "string", minLength: 16, maxLength: 128 },
    });
  if (operationId === "preferences.update" || operationId === "profile.update")
    parameters.push({
      name: "If-Match",
      in: "header",
      required: true,
      schema: { type: "string" },
    });
  if (
    ["preferences.get", "profile.get", "events.teams"].includes(operationId)
  ) {
    parameters.push({
      name: "If-None-Match",
      in: "header",
      schema: { type: "string" },
    });
    if (operationId === "preferences.get")
      parameters.push({
        name: "X-Lovat-Min-Revision",
        in: "header",
        schema: { type: "string" },
      });
  }
  if (operationId === "preferences.options") {
    parameters.push(
      {
        name: "kind",
        in: "query",
        required: true,
        schema: {
          type: "string",
          enum: ["current_events", "source_teams", "source_tournaments"],
        },
      },
      {
        name: "season",
        in: "query",
        required: true,
        schema: { type: "integer", minimum: 1992, maximum: 2200 },
      },
      { name: "q", in: "query", schema: { type: "string", maxLength: 80 } },
    );
  }
  if (operationId === "preferences.options" || operationId === "events.teams") {
    parameters.push(
      { name: "cursor", in: "query", schema: { type: "string" } },
      {
        name: "limit",
        in: "query",
        schema: {
          type: "integer",
          minimum: 1,
          maximum: operationId === "events.teams" ? 100 : 50,
        },
      },
    );
  }
  if (operationId === "auth.getBootstrap")
    parameters.push({
      name: "clientSchemaVersion",
      in: "query",
      schema: { type: "integer", enum: [2] },
    });
  if (operationId === "auth.listSessions") {
    parameters.push({
      name: "cursor",
      in: "query",
      schema: { type: "string" },
    });
    parameters.push({
      name: "limit",
      in: "query",
      schema: { type: "integer", minimum: 1, maximum: 50, default: 50 },
    });
    parameters.push({
      name: "status",
      in: "query",
      schema: { type: "string", enum: ["active", "all"], default: "active" },
    });
  }
  const responses = Object.fromEntries(
    op.statuses.map((status) => [
      status,
      {
        description: "Success",
        content: { "application/json": { schema: Envelope(op.output) } },
      },
    ]),
  );
  responses.default = {
    description: "Problem",
    content: { "application/problem+json": { schema: Problem } },
  };
  if (["preferences.get", "profile.get", "events.teams"].includes(operationId))
    responses[304] = { description: "Authorized unchanged representation" };
  paths[op.path] ??= {};
  paths[op.path][op.method.toLowerCase()] = {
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
