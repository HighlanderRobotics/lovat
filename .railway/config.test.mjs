import assert from "node:assert/strict";
import { test } from "node:test";
import { createRailwayContext } from "railway/iac";
import config, { partial } from "./railway.ts";

test("Wait for CI requires an explicit setting when rendering a plan", (t) => {
  const previous = process.env.RAILWAY_WAIT_FOR_CI;
  t.after(() => {
    if (previous === undefined) delete process.env.RAILWAY_WAIT_FOR_CI;
    else process.env.RAILWAY_WAIT_FOR_CI = previous;
  });
  const context = createRailwayContext({ environment: "production" });
  const sourceSettings = () =>
    config(context).resources.map((app) => app.source.checkSuites);

  delete process.env.RAILWAY_WAIT_FOR_CI;
  assert(sourceSettings().every((enabled) => enabled === false));
  process.env.RAILWAY_WAIT_FOR_CI = "true";
  assert(sourceSettings().every((enabled) => enabled === true));
  process.env.RAILWAY_WAIT_FOR_CI = "false";
  assert(sourceSettings().every((enabled) => enabled === false));
  process.env.RAILWAY_WAIT_FOR_CI = "yes";
  assert.throws(
    () => config(context),
    /RAILWAY_WAIT_FOR_CI must be true or false/,
  );
});

for (const environment of ["production", "staging"]) {
  test(`${environment} retains deployment contracts`, () => {
    const graph = config(
      createRailwayContext({ environment, projectName: "lovat" }),
    );
    assert.equal(partial, "lovat-apps");
    assert.deepEqual(graph.resources.map((r) => r.name).sort(), [
      "api",
      "dashboard",
      "learn",
      "website",
      "worker",
    ]);
    const service = (name) => graph.resources.find((r) => r.name === name);
    for (const resource of graph.resources) {
      assert.equal(resource.build.builder, "DOCKERFILE");
      assert(resource.build.watchPatterns.includes("/.railway/**"));
      assert.equal(
        resource.deploy.sleepApplication,
        resource.name === "worker" ? undefined : true,
      );
      assert.equal(
        resource.deploy.restartPolicyType ?? "ON_FAILURE",
        resource.name === "worker" && environment === "production"
          ? "NEVER"
          : "ON_FAILURE",
      );
      // Keep source connections and credential values during adoption.
      assert.equal(resource.source.repo, "HighlanderRobotics/lovat");
      assert.equal(
        resource.source.branch,
        environment === "staging" && resource.name === "api"
          ? "rohanseshan/lvt-243-ground-up-server-rewrite"
          : environment === "staging" && resource.name === "dashboard"
            ? "jackshim/dashboard-home-integration"
            : "main",
      );
      assert(Object.keys(resource.variables).length > 0);
      for (const [name, value] of Object.entries(resource.variables)) {
        assert.deepEqual(
          value,
          resource.name === "worker" && name === "WORKER_MODE"
            ? {
                type: "literal",
                value:
                  environment === "production" ? "scheduled" : "continuous",
              }
            : { type: "preserve" },
        );
      }
    }
    const api = service("api");
    assert.equal(
      api.build.dockerfilePath,
      environment === "staging"
        ? "apps/api/Dockerfile"
        : "apps/server/Dockerfile",
    );
    assert(api.build.watchPatterns.includes("/packages/db/**"));
    if (environment === "production") {
      assert(api.deploy.startCommand.includes("db:deploy && exec npm start"));
      assert(api.deploy.startCommand.includes("$DATABASE_PRIVATE_URL"));
    } else {
      assert.equal(api.deploy.startCommand, "bun --smol dist/server.js");
      assert.equal(
        service("dashboard").source.rootDirectory,
        "/apps/dashboard-tauri",
      );
    }
    assert.equal(
      api.deploy.healthcheckPath,
      environment === "staging" ? "/health/ready" : "/status",
    );
    assert.deepEqual(
      api.deploy.limitOverride,
      environment === "staging"
        ? { containers: { cpu: 2, memoryBytes: 2147483648 } }
        : undefined,
    );
    const worker = service("worker");
    assert.equal(
      worker.deploy.healthcheckPath,
      environment === "production" ? undefined : "/health",
    );
    assert.equal(
      worker.deploy.cronSchedule,
      environment === "production" ? "0 */6 * * *" : undefined,
    );
    assert.equal(worker.deploy.drainingSeconds, 60);
    assert.equal(worker.deploy.startCommand, "bun index.ts");
    assert.deepEqual(worker.deploy.multiRegionConfig, {
      "us-west2": { numReplicas: 1 },
    });
    for (const name of ["dashboard", "learn", "website"]) {
      assert.equal(service(name).deploy.healthcheckPath, "/healthz");
    }
  });
}

test("refuses missing environment context rather than dropping staging limits", () => {
  for (const environment of [undefined, "", "   "]) {
    assert.throws(
      () => config(createRailwayContext({ environment })),
      /environment context is required/,
    );
  }
});

test("refuses preview plans without an explicit source branch", () => {
  const previous = process.env.RAILWAY_CONFIG_BRANCH;
  delete process.env.RAILWAY_CONFIG_BRANCH;
  try {
    assert.throws(
      () => config(createRailwayContext({ environment: "lovat-pr-115" })),
      /RAILWAY_CONFIG_BRANCH/,
    );
    process.env.RAILWAY_CONFIG_BRANCH = "example/preview";
    const graph = config(createRailwayContext({ environment: "lovat-pr-115" }));
    for (const service of graph.resources)
      assert.equal(service.source.branch, "example/preview");
  } finally {
    if (previous === undefined) delete process.env.RAILWAY_CONFIG_BRANCH;
    else process.env.RAILWAY_CONFIG_BRANCH = previous;
  }
});

test("preview retains inherited sleeping and API limits without owning databases", (t) => {
  const previous = process.env.RAILWAY_CONFIG_BRANCH;
  process.env.RAILWAY_CONFIG_BRANCH =
    "jackshim415/lvt-334-server-redact-request-analytics-and";
  t.after(() => {
    if (previous === undefined) {
      delete process.env.RAILWAY_CONFIG_BRANCH;
    } else {
      process.env.RAILWAY_CONFIG_BRANCH = previous;
    }
  });
  const graph = config(
    createRailwayContext({ environment: "lovat-pr-128", projectName: "lovat" }),
  );
  assert.equal(graph.resources.length, 5);
  for (const resource of graph.resources) {
    assert.equal(resource.source.branch, process.env.RAILWAY_CONFIG_BRANCH);
    assert.equal(
      resource.deploy.sleepApplication,
      resource.name === "worker" ? undefined : true,
    );
  }
  const api = graph.resources.find((r) => r.name === "api");
  assert.deepEqual(api.deploy.limitOverride, {
    containers: { cpu: 2, memoryBytes: 2147483648 },
  });
});

test("offseason cron uses a finite batch without a health listener or restarts", () => {
  const previous = process.env.RAILWAY_WORKER_CRON;
  process.env.RAILWAY_WORKER_CRON = "0 18 * * *";
  try {
    const graph = config(createRailwayContext({ environment: "production" }));
    const worker = graph.resources.find((r) => r.name === "worker");
    assert.deepEqual(worker.variables.WORKER_MODE, {
      type: "literal",
      value: "batch",
    });
    assert.equal(worker.deploy.cronSchedule, "0 18 * * *");
    assert.equal(worker.deploy.restartPolicyType, "NEVER");
    assert.equal(worker.deploy.healthcheckPath, undefined);
  } finally {
    if (previous === undefined) delete process.env.RAILWAY_WORKER_CRON;
    else process.env.RAILWAY_WORKER_CRON = previous;
  }
  const worker = config(
    createRailwayContext({ environment: "production" }),
  ).resources.find((r) => r.name === "worker");
  assert.equal(worker.deploy.cronSchedule, "0 */6 * * *");
  assert.equal(worker.deploy.healthcheckPath, undefined);
});

test("scheduled event mode requires six-hour starts and retains automatic competition windows", () => {
  const previousCron = process.env.RAILWAY_WORKER_CRON;
  const previousMode = process.env.RAILWAY_WORKER_MODE;
  try {
    process.env.RAILWAY_WORKER_MODE = "scheduled";
    process.env.RAILWAY_WORKER_CRON = "0 18 * * *";
    assert.throws(
      () => config(createRailwayContext({ environment: "production" })),
      /six-hour Cron/,
    );
    process.env.RAILWAY_WORKER_CRON = "0 */6 * * *";
    const worker = config(
      createRailwayContext({ environment: "production" }),
    ).resources.find((r) => r.name === "worker");
    assert.deepEqual(worker.variables.WORKER_MODE, {
      type: "literal",
      value: "scheduled",
    });
    assert.equal(worker.deploy.cronSchedule, "0 */6 * * *");
  } finally {
    if (previousCron === undefined) delete process.env.RAILWAY_WORKER_CRON;
    else process.env.RAILWAY_WORKER_CRON = previousCron;
    if (previousMode === undefined) delete process.env.RAILWAY_WORKER_MODE;
    else process.env.RAILWAY_WORKER_MODE = previousMode;
  }
});

test("an explicit empty Cron safely restores continuous production mode", () => {
  const previous = process.env.RAILWAY_WORKER_CRON;
  process.env.RAILWAY_WORKER_CRON = "";
  try {
    const worker = config(
      createRailwayContext({ environment: "production" }),
    ).resources.find((r) => r.name === "worker");
    assert.equal(worker.deploy.cronSchedule, undefined);
    assert.equal(worker.deploy.healthcheckPath, "/health");
    assert.deepEqual(worker.variables.WORKER_MODE, {
      type: "literal",
      value: "continuous",
    });
  } finally {
    if (previous === undefined) delete process.env.RAILWAY_WORKER_CRON;
    else process.env.RAILWAY_WORKER_CRON = previous;
  }
});
