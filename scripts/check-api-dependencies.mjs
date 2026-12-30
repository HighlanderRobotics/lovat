import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const fromContracts = createRequire(
  new URL("../packages/contracts/package.json", import.meta.url),
);
const { preProcessFile } = fromContracts("typescript");

const packages = [
  { directory: "packages/contracts", allowed: ["@lovat/games"] },
  { directory: "packages/db", allowed: [] },
  { directory: "packages/api", allowed: ["@lovat/games", "@lovat/forms"] },
  { directory: "packages/forms", allowed: [] },
  { directory: "packages/dashboard-core", allowed: [] },
  { directory: "packages/games", allowed: [] },
  {
    directory: "packages/analysis",
    allowed: ["@lovat/games", "@lovat/contracts"],
    legacy: ["@lovat/api"],
  },
  { directory: "packages/api-client", allowed: ["@lovat/contracts"] },
  {
    directory: "apps/api",
    allowed: [
      "@lovat/contracts",
      "@lovat/db",
      "@lovat/games",
      "@lovat/analysis",
      "@lovat/cache",
      "@lovat/mdef",
    ],
    legacy: ["@lovat/api"],
  },
  {
    directory: "apps/worker",
    entries: ["src", "index.ts"],
    allowed: ["@lovat/contracts", "@lovat/db", "@lovat/games", "@lovat/cache"],
    legacy: ["@lovat/api"],
  },
];

function sources(path) {
  if (!/\.[cm]?tsx?$/.test(path)) {
    return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
      if (entry.isDirectory() && entry.name !== "generated")
        return sources(resolve(path, entry.name));
      if (entry.isFile() && /\.[cm]?tsx?$/.test(entry.name))
        return [resolve(path, entry.name)];
      return [];
    });
  }
  return [path];
}

const nodes = new Map();
const failures = [];
for (const { directory, entries = ["src"], allowed, legacy = [] } of packages) {
  const location = resolve(root, directory);
  const manifest = JSON.parse(
    readFileSync(resolve(location, "package.json"), "utf8"),
  );
  const allowedSet = new Set([...allowed, ...legacy]);
  const declared = new Set(
    [
      ...Object.keys(manifest.dependencies ?? {}),
      ...Object.keys(manifest.devDependencies ?? {}),
      ...Object.keys(manifest.peerDependencies ?? {}),
      ...Object.keys(manifest.optionalDependencies ?? {}),
    ].filter((name) => name.startsWith("@lovat/")),
  );
  nodes.set(manifest.name, declared);
  for (const name of declared) {
    if (!allowedSet.has(name))
      failures.push(directory + " cannot depend on " + name);
  }

  for (const file of entries.flatMap((entry) =>
    sources(resolve(location, entry)),
  )) {
    const contents = readFileSync(file, "utf8");
    for (const { fileName: specifier } of preProcessFile(contents, true, true)
      .importedFiles) {
      const label = relative(root, file);
      if (specifier.startsWith("@lovat/")) {
        const name = specifier.split("/").slice(0, 2).join("/");
        if (!declared.has(name) || !allowedSet.has(name)) {
          failures.push(label + " cannot import " + specifier);
        }
      } else if (specifier.startsWith(".") || specifier.startsWith("/")) {
        const target = relative(location, resolve(dirname(file), specifier));
        if (target === ".." || target.startsWith("../")) {
          failures.push(label + " imports outside its package: " + specifier);
        }
      }
    }
  }
}

const visited = new Set();
function checkCycles(name, stack = []) {
  if (stack.includes(name)) {
    failures.push(
      "Circular package dependency: " + [...stack, name].join(" → "),
    );
    return;
  }
  if (visited.has(name) || !nodes.has(name)) return;
  for (const dependency of nodes.get(name))
    checkCycles(dependency, [...stack, name]);
  visited.add(name);
}
for (const name of nodes.keys()) checkCycles(name);

if (failures.length) {
  for (const failure of failures) console.error(failure);
  process.exitCode = 1;
} else {
  console.log("API package boundaries checked");
}
