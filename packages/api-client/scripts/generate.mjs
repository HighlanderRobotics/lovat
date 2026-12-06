import { readFileSync, writeFileSync } from "node:fs";
import { operations } from "@lovat/contracts";

const names = new Set();
const methods = Object.keys(operations).map((id) => {
  const name = id.replace(/\.([a-z])/g, (_, letter) => letter.toUpperCase());
  if (
    names.has(name) ||
    !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name) ||
    name === "request"
  )
    throw new Error("Invalid generated client method " + id);
  names.add(name);
  const operation = JSON.stringify(id);
  return `    ${name}: (options: RequestOptions<${operation}>) => request(${operation}, options),`;
});

const content = [
  "// Generated from @lovat/contracts. Run npm run build to regenerate.",
  'import type { RequestOperation, RequestOptions } from "./transport.js";',
  "",
  "export function generateMethods(request: RequestOperation) {",
  "  return {",
  ...methods,
  "  };",
  "}",
  "",
].join("\n");
const destination = new URL("../src/generated.ts", import.meta.url);
if (process.argv.includes("--check")) {
  if (readFileSync(destination, "utf8") !== content)
    throw new Error("Generated Lovat client is stale");
} else {
  writeFileSync(destination, content);
}
