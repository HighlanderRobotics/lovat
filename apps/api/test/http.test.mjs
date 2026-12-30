import { startApi } from "../dist/runtime.js";
import { legacyAnalysisInput } from "@lovat/analysis/2026";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createApi } from "../dist/app.js";
import { HttpError } from "../dist/errors.js";
import { report, scope } from "./fixtures.mjs";

async function fixture(t, overrides = {}) {
  const loads = [];
  const logs = [];
  const api = createApi({
    authenticate: async (header) => {
      if (header !== "Bearer token")
        throw new HttpError(401, "UNAUTHORIZED", "Denied");
      return scope;
    },
    repository: {
      loadReports: async (...args) => {
        loads.push(args);
        return [legacyAnalysisInput(report())];
      },
    },
    ready: async () => true,
    log: (event) => logs.push(event),
    ...overrides,
  });
  const runtime = startApi(api, { port: 0, hostname: "127.0.0.1" });
  t.after(() => runtime.stop(true));
  return {
    ...api,
    loads,
    logs,
    url: runtime.url,
  };
}
const post = (body) => ({
  method: "POST",
  headers: {
    Authorization: "Bearer token",
    "Content-Type": "application/json",
  },
  body: JSON.stringify(body),
});
test("analysis loads once for many metrics and forwards mandatory auth scope", async (t) => {
  const api = await fixture(t);
  const response = await fetch(
    api.url + "/v3/analysis",
    post({ teams: [8033], metrics: ["totalPoints", "driverAbility"] }),
  );
  assert.equal(response.status, 200);
  assert.equal(
    (await response.json()).teams["8033"].metrics.driverAbility.value,
    3,
  );
  assert.equal(api.loads.length, 1);
  assert.deepEqual(api.loads[0][0], scope);
  assert.equal(api.loads[0][2].has("events"), true);
  assert.equal(response.headers.get("cache-control"), "no-store");
});
test("analysis rejects unknown metrics, invalid selectors and excessive bodies before loading", async (t) => {
  const api = await fixture(t);
  for (const body of [
    { teams: [8033], metrics: ["unknown"] },
    { teams: [8033], metrics: ["totalPoints"], sources: { mode: "EXCLUDE" } },
  ]) {
    assert.equal(
      (await fetch(api.url + "/v3/analysis", post(body))).status,
      400,
    );
  }
  assert.equal(
    (
      await fetch(
        api.url + "/v3/analysis",
        post({ padding: "x".repeat(70000) }),
      )
    ).status,
    413,
  );
  assert.equal(api.loads.length, 0);
});
test("analysis intersects source selectors and short-circuits an empty intersection", async (t) => {
  const api = await fixture(t);
  const request = { teams: [8033], metrics: ["driverAbility"] };
  const narrowed = await fetch(
    api.url + "/v3/analysis",
    post({
      ...request,
      sources: { teamNumbers: [8033, 1678], tournamentKeys: ["2026test"] },
    }),
  );
  assert.equal(narrowed.status, 200);
  assert.deepEqual(api.loads[0][0].sources, {
    teams: { mode: "INCLUDE", items: [8033] },
    tournaments: { mode: "INCLUDE", items: ["2026test"] },
  });
  for (const selection of [
    { sources: { teamNumbers: [1678] } },
    { sources: { tournamentKeys: [] } },
    { matchKeys: [] },
    { reliability: [] },
  ]) {
    const response = await fetch(
      api.url + "/v3/analysis",
      post({ ...request, ...selection }),
    );
    assert.equal(response.status, 200);
    assert.equal(
      (await response.json()).teams["8033"].metrics.driverAbility.samples,
      0,
    );
  }
  assert.equal(api.loads.length, 1);
});
test("authentication, origin policy and unexpected failures are sanitized", async (t) => {
  const api = await fixture(t, {
    repository: {
      loadReports: async () => {
        throw new Error("database password");
      },
    },
  });
  assert.equal((await fetch(api.url + "/v3/metrics")).status, 401);
  assert.equal(
    (
      await fetch(api.url + "/v3/metrics", {
        headers: { origin: "https://untrusted.example" },
      })
    ).status,
    403,
  );
  const response = await fetch(
    api.url + "/v3/analysis",
    post({ teams: [8033], metrics: ["driverAbility"] }),
  );
  assert.equal(response.status, 500);
  assert.equal((await response.text()).includes("password"), false);
  assert.equal(
    api.logs.some((log) => JSON.stringify(log).includes("token")),
    false,
  );
});
test("readiness reflects dependencies and draining preserves liveness", async (t) => {
  const api = await fixture(t, { ready: async () => false });
  assert.equal((await fetch(api.url + "/health/ready")).status, 503);
  api.drain();
  assert.equal((await fetch(api.url + "/health/live")).status, 200);
  assert.equal(
    (
      await fetch(api.url + "/v3/metrics", {
        headers: { Authorization: "Bearer token" },
      })
    ).status,
    503,
  );
});

test("legacy probes preserve status payloads, readiness and liveness during drain", async (t) => {
  let isReady = true;
  let probes = 0;
  const api = await fixture(t, {
    ready: async () => {
      probes++;
      return isReady;
    },
  });
  const expectProbe = async (path, status, body) => {
    const response = await fetch(api.url + path);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { status: body });
  };
  await expectProbe("/live", 200, "live");
  assert.equal(probes, 0);
  await expectProbe("/ready", 200, "ready");
  isReady = false;
  await expectProbe("/ready", 503, "not_ready");
  api.drain();
  await expectProbe("/live", 200, "live");
  await expectProbe("/ready", 503, "not_ready");
  assert.equal(probes, 2);
});
test("internal metric validation failures return sanitized server errors", async (t) => {
  const api = await fixture(t, {
    repository: {
      loadReports: async () => [
        legacyAnalysisInput(report({ driverAbility: NaN })),
      ],
    },
  });
  const response = await fetch(
    api.url + "/v3/analysis",
    post({ teams: [8033], metrics: ["driverAbility"] }),
  );
  assert.equal(response.status, 500);
  assert.equal((await response.json()).code, "INTERNAL_SERVER_ERROR");
});
test("concurrency admission stays bounded while a repository call is in flight", async (t) => {
  let release;
  let signalStarted;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const started = new Promise((resolve) => {
    signalStarted = resolve;
  });
  const api = await fixture(t, {
    maxConcurrent: 1,
    repository: {
      loadReports: async () => {
        signalStarted();
        await gate;
        return [legacyAnalysisInput(report())];
      },
    },
  });
  const first = fetch(
    api.url + "/v3/analysis",
    post({ teams: [8033], metrics: ["driverAbility"] }),
  );
  await started;
  try {
    const overloaded = await fetch(api.url + "/v3/metrics", {
      headers: { Authorization: "Bearer token" },
    });
    assert.equal(overloaded.status, 503);
  } finally {
    release();
    assert.equal((await first).status, 200);
  }
});

test("Elysia decodes route parameters once and rejects malformed path encoding", async (t) => {
  const { ServiceRouter } = await import("../dist/http/router.js");
  const router = new ServiceRouter();
  router.add("GET", "/encoded/:id", "public", async (ctx) => ctx.params);
  const api = await fixture(t, {
    services: {
      router,
      db: {},
      authenticate: async () => {
        throw Error("Unexpected authentication");
      },
    },
  });
  assert.deepEqual(await (await fetch(api.url + "/encoded/a%252Fb")).json(), {
    id: "a%2Fb",
  });
  assert.equal((await fetch(api.url + "/encoded/%ZZ")).status, 400);
});
test("JSON depth is bounded before recursive game schema validation", async (t) => {
  const api = await fixture(t);
  let body = {};
  for (let i = 0; i < 70; i++) body = { nested: body };
  const response = await fetch(api.url + "/v3/analysis", post(body));
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "INVALID_JSON");
  assert.equal(api.loads.length, 0);
});
