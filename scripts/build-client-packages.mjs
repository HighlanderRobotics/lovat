import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const target = process.argv[2];
if (!["collection", "dashboard"].includes(target))
  throw new Error("Select collection or dashboard");
const packages = [
  "games",
  "forms",
  "contracts",
  ...(target === "dashboard" ? ["dashboard-core"] : []),
];
for (const name of packages) {
  const cwd = fileURLToPath(
    new URL("../packages/" + name + "/", import.meta.url),
  );
  for (const args of [
    ["ci", "--ignore-scripts", "--include=dev", "--no-audit", "--no-fund"],
    ["run", name === "contracts" ? "compile" : "build"],
  ]) {
    const result = spawnSync(
      process.platform === "win32" ? "npm.cmd" : "npm",
      args,
      { cwd, stdio: "inherit", shell: process.platform === "win32" },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}
