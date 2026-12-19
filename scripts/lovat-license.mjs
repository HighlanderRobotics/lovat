import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const spdx = "AGPL-3.0-only";
const candidate = "docs/licensing/proposed/AGPL-3.0-only.txt";
const licenseHash = "0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0";
const packages = [
  ".railway", "apps/collection", "apps/learn",
  "apps/server", "apps/website", "apps/worker", "packages/db", "tools/pr-reviewer",
];
const notices = [
  "apps/dashboard/packages/chips_input/LICENSE",
  "apps/dashboard/assets/fonts/Heebo-OFL.txt",
  "apps/dashboard/assets/fonts/RobotoMono-Apache-2.0.txt",
  "apps/collection/assets/fonts/Heebo-OFL.txt",
  "apps/collection/assets/fonts/Material-Symbols-Apache-2.0.txt",
  "apps/website/static/notices/SvelteKit-MIT.txt",
];

const [command, value, ...extra] = process.argv.slice(2);
const root = resolve(import.meta.dirname, "..");
const file = (path) => resolve(root, path);
const read = (path) => readFileSync(file(path));
const json = (path) => JSON.parse(read(path));
const write = (path, data) => writeFileSync(file(path), data);
const writeJson = (path, data) => {
  const indent = read(path).toString().match(/\n([\t ]+)"/)?.[1] ?? "  ";
  write(path, JSON.stringify(data, null, indent) + "\n");
};
const npmLock = (dir) => dir === "apps/worker" ? null : `${dir}/package-lock.json`;
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

function license(path) {
  const bytes = read(path);
  assert(createHash("sha256").update(bytes).digest("hex") === licenseHash, `${path} does not match the canonical AGPL text`);
  return bytes;
}

function verify() {
  license(candidate);
  for (const path of notices) {
    assert(read(path).length > 0, `Missing or empty third-party notice: ${path}`);
  }

  const active = existsSync(file("LICENSE"));
  if (active) {
    license("LICENSE");
    assert(read("LICENSE-SCOPE.md").includes(Buffer.from(spdx)), "Missing first-party license scope");
  } else {
    assert(!existsSync(file("LICENSE-SCOPE.md")), "License scope exists without root license");
  }

  for (const dir of packages) {
    const manifest = json(`${dir}/package.json`);
    const lockPath = npmLock(dir);
    const rootPackage = lockPath ? json(lockPath).packages?.[""] : null;
    assert(!lockPath || rootPackage?.name === manifest.name, `Lockfile root does not match ${dir}`);
    if (active) {
      assert(manifest.license === spdx && (!lockPath || rootPackage.license === spdx), `Incorrect license metadata in ${dir}`);
    } else {
      assert(manifest.license !== spdx && rootPackage?.license !== spdx, `Premature license declaration in ${dir}`);
    }
  }

  return active;
}

try {
  assert(extra.length === 0, "Unexpected arguments");
  if (command === "check" && value === undefined) {
    console.log(verify() ? "Active AGPL license and notices verified." : "Draft AGPL text and notices verified; not activated.");
  } else if (command === "source-url") {
    assert(/^[0-9a-f]{40}$/.test(value ?? ""), "Supply the full lowercase commit SHA used for the release");
    console.log(`https://github.com/HighlanderRobotics/lovat/archive/${value}.tar.gz`);
  } else if (command === "activate") {
    assert(!verify(), "AGPL activation already exists");
    assert(value && /^https:\/\/[A-Za-z0-9.-]+\/[^\s<>()]+$/.test(value), "Provide the HTTPS link to the recorded LVT-392 approval");
    const staged = license(candidate);
    for (const dir of packages) {
      const manifest = json(`${dir}/package.json`);
      const lockPath = npmLock(dir);
      manifest.license = spdx;
      writeJson(`${dir}/package.json`, manifest);
      if (lockPath) {
        const lock = json(lockPath);
        lock.packages[""].license = spdx;
        if (Object.hasOwn(lock, "license")) lock.license = spdx;
        writeJson(lockPath, lock);
      }
    }
    write("LICENSE", staged);
    write("LICENSE-SCOPE.md", [
      "# Lovat license scope",
      "",
      "SPDX-License-Identifier: AGPL-3.0-only",
      "",
      "First-party Lovat software covered by the recorded approval is licensed under the GNU Affero General Public License, version 3 only. See [LICENSE](LICENSE).",
      "",
      "This does not relicense third-party code or assets, trademarks, scouting data, standalone projects, or separately licensed content. Original terms and notices remain in effect.",
      "",
      `Approval record: <${value}>.`,
      "",
      "See [licensing and distribution](docs/licensing/README.md) for scope, notices, and release requirements.",
      "",
    ].join("\n"));
    verify();
    console.log("Prepared adoption changes locally. Review the diff and release requirements before merging.");
  } else {
    throw new Error("Usage: node scripts/lovat-license.mjs check | source-url FULL_SHA | activate APPROVAL_URL");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
