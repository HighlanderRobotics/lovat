import { readFileSync, writeFileSync } from "node:fs";
import { operations } from "../dist/index.js";

const root = new URL("../../../", import.meta.url);
const index = readFileSync(new URL("docs/rewrite/api/README.md", root), "utf8");
const entries = [
  ...index.matchAll(
    /^\| \[([^\]]+)\]\(([^)]+)\) \| (GET|POST|PATCH|PUT|DELETE) \| `([^`]+)` \|/gm,
  ),
];
if (entries.length !== 108)
  throw new Error(
    `Expected the reviewed 108-operation specification; found ${entries.length}`,
  );
const ids = new Set();
const paths = new Set();
const status = entries.map(([, id, reference, method, path]) => {
  if (ids.has(id) || paths.has(`${method} ${path}`))
    throw new Error(`Duplicate contract: ${id}`);
  ids.add(id);
  paths.add(`${method} ${path}`);
  const actual = operations[id];
  if (actual && (actual.path !== path || actual.method !== method))
    throw new Error(`Specification mismatch: ${id}`);
  return {
    operationId: id,
    method,
    path,
    specification: `api/${reference}`,
    status: actual ? "implemented" : "pending",
  };
});
for (const id of Object.keys(operations))
  if (!ids.has(id)) throw new Error(`Unspecified operation: ${id}`);
const content =
  JSON.stringify(
    {
      specificationCommit: "43922e2b",
      scope:
        "Server API; frontend integration and release gates tracked separately",
      operations: status,
    },
    null,
    2,
  ) + "\n";
const file = new URL("docs/rewrite/implementation-status.json", root);
if (process.argv.includes("--check")) {
  if (readFileSync(file, "utf8") !== content)
    throw new Error("Implementation status is stale");
} else writeFileSync(file, content);
