import { readFileSync, writeFileSync } from "node:fs";
import { operations } from "@lovat/contracts";

const methods = Object.keys(operations)
  .map((id) => {
    const name = id.replace(/\.([a-z])/g, (_, character) =>
      character.toUpperCase(),
    );
    return `    ${name}: (options: RequestOptions<"${id}">) => request("${id}", options),`;
  })
  .join("\n");
const content = `// Generated from @lovat/contracts. Run npm run generate.\nimport { createTransport, type RequestOptions } from "./transport.js";\nexport * from "./transport.js";\nexport function createClient(config: Parameters<typeof createTransport>[0]) {\n  const request = createTransport(config);\n  return {\n${methods}\n  };\n}\n`;
const path = new URL("../src/index.ts", import.meta.url);
if (process.argv.includes("--check")) {
  if (readFileSync(path, "utf8") !== content)
    throw new Error("Generated client is stale");
} else writeFileSync(path, content);
