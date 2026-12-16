import ts from "typescript";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname, relative, sep } from "node:path";
const root = resolve(import.meta.dirname, "../../..");
const inventory = [];
function strings(node) {
  if (ts.isStringLiteral(node)) return [node.text];
  if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap(strings);
  return [];
}
function visit(file, prefix = "", inherited = [], stack = []) {
  if (stack.includes(file)) throw new Error("Router import cycle");
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const imports = new Map();
  const routerNames = new Set();
  const calls = [];
  function scan(node) {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      node.moduleSpecifier.text.startsWith(".")
    ) {
      const target = resolve(
        dirname(file),
        node.moduleSpecifier.text.replace(/\.js$/, ".ts"),
      );
      if (node.importClause?.name)
        imports.set(node.importClause.name.text, target);
      for (const binding of node.importClause?.namedBindings &&
      ts.isNamedImports(node.importClause.namedBindings)
        ? node.importClause.namedBindings.elements
        : [])
        imports.set(binding.name.text, target);
    }
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isCallExpression(node.initializer)
    ) {
      const name = node.initializer.expression.getText(source);
      if (name === "Router" || name === "express")
        routerNames.add(node.name.text);
    }
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression)
    )
      calls.push(node);
    ts.forEachChild(node, scan);
  }
  scan(source);
  let middleware = [...inherited];
  for (const call of calls) {
    if (!routerNames.has(call.expression.expression.getText(source))) continue;
    const method = call.expression.name.text;
    if (!["get", "post", "put", "patch", "delete", "use"].includes(method))
      continue;
    const paths = call.arguments[0] ? strings(call.arguments[0]) : [];
    const handlers = [...call.arguments].slice(paths.length ? 1 : 0);
    if (method === "use") {
      for (const handler of handlers) {
        const target = ts.isIdentifier(handler)
          ? imports.get(handler.text)
          : undefined;
        if (
          target &&
          (target.endsWith("routes.ts") || target.endsWith("index.ts"))
        ) {
          for (const path of paths.length ? paths : [""])
            visit(target, (prefix + path).replace(/\/$/, ""), middleware, [
              ...stack,
              file,
            ]);
        }
      }
      if (!paths.length)
        middleware = [
          ...middleware,
          ...handlers
            .filter(ts.isIdentifier)
            .map((h) => h.text)
            .filter((h) => !imports.get(h)?.endsWith("routes.ts")),
        ];
      continue;
    }
    for (const path of paths)
      inventory.push({
        method: method.toUpperCase(),
        path: (prefix + path).replace(/\/$/, "") || "/",
        source: relative(root, file).split(sep).join("/"),
        handlers: handlers
          .map((h) => h.getText(source))
          .filter((h) => /^[a-zA-Z_$][\w.$]*$/.test(h)),
        middleware,
        replacement: null,
      });
  }
}
visit(resolve(root, "apps/server/src/app.ts"));
inventory.sort(
  (a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method),
);
const { legacyProbeEndpoints } = await import("../dist/app.js");
const { createServices } = await import("../dist/services/index.js");
const replacement = createServices({
  baseUrl: "https://api.lovat.app",
  commit: "inventory",
  analyze: async () => {
    throw new Error("Inventory must not invoke handlers");
  },
});
const endpoints = [...replacement.endpoints, ...legacyProbeEndpoints];
for (const entry of inventory) {
  const handler = endpoints.find(
    (endpoint) =>
      endpoint.method === entry.method && endpoint.path === entry.path,
  );
  entry.replacement = handler
    ? {
        source: handler.module,
        policy: handler.policy,
        coverage: "registration",
      }
    : null;
}
const content = JSON.stringify(inventory, null, 2) + "\n";
const destination = resolve(import.meta.dirname, "../legacy-routes.json");
if (process.argv.includes("--check")) {
  if (readFileSync(destination, "utf8") !== content)
    throw new Error("Legacy route inventory changed; run npm run inventory");
} else writeFileSync(destination, content);
console.log(
  inventory.length +
    " legacy HTTP routes inventoried; " +
    inventory.filter((entry) => entry.replacement).length +
    " replacement handlers registered. Registration does not establish behavioral parity.",
);

const { operations } = await import("@lovat/contracts");
const appStatus = JSON.parse(
  readFileSync(
    resolve(root, "docs/rewrite/implementation-status.json"),
    "utf8",
  ),
);
const byId = new Map(
  appStatus.operations.map((entry) => [entry.operationId, entry]),
);
if (byId.size !== appStatus.operations.length)
  throw new Error("Duplicate operation IDs in the v2 implementation inventory");
for (const [id, route] of Object.entries(operations)) {
  const entry = byId.get(id);
  if (
    entry?.status !== "implemented" ||
    entry.method !== route.method ||
    entry.path !== route.path
  )
    throw new Error(
      "The v2 contract and implementation inventory disagree: " + id,
    );
}
const implemented = appStatus.operations.filter(
  (entry) => entry.status === "implemented",
);
if (implemented.length !== Object.keys(operations).length)
  throw new Error(
    "The v2 implementation inventory includes an unregistered operation",
  );
const pending = appStatus.operations.length - implemented.length;
console.log(
  implemented.length +
    "/" +
    appStatus.operations.length +
    " v2 App API route contracts registered; " +
    pending +
    " pending.",
);
if (pending && process.argv.includes("--require-v2-complete"))
  throw new Error("The v2 App API release is incomplete");
