import test from "node:test";
import assert from "node:assert/strict";
import {
  dashboardLogin,
  stagingLoginOrigin,
  nativeLoginReturn,
} from "../dist/index.js";

const state = "b".repeat(64),
  accessToken = "pilot." + "a".repeat(43);
function client(overrides = {}) {
  const requests = [];
  const instance = dashboardLogin({
    api: stagingLoginOrigin,
    platform: "ios",
    hash: async () => "e".repeat(64),
    random: () => state,
    open: async (url) => {
      assert.ok(!url.includes("verifier"));
      return new URL(
        nativeLoginReturn + "?state=" + state + "&lovatCode=fixture",
      );
    },
    send: async (url, options) => {
      requests.push([url, JSON.parse(options.body)]);
      return Response.json({
        accessToken,
        profileId: "a",
        expiresAt: Date.now() + 10000,
      });
    },
    ...overrides,
  });
  return { instance, requests };
}
for (const provider of ["google", "apple"])
  test(provider + " exchanges code once and clears credentials", async () => {
    const { instance, requests } = client();
    await instance.login({ provider });
    assert.equal((await instance.session()).accessToken, accessToken);
    assert.deepEqual(requests[0][1], { code: "fixture", verifier: state });
    instance.clear();
    assert.equal(await instance.session(), null);
    assert.equal(requests.length, 2);
  });
test("email keeps password out of URLs and trims only email", async () => {
  const { instance, requests } = client();
  await instance.login({
    provider: "email",
    email: " lead@example.org ",
    password: " exact ",
  });
  assert.deepEqual(requests[0], [
    stagingLoginOrigin + "/api/auth/dashboard/email",
    { email: "lead@example.org", password: " exact ", platform: "ios" },
  ]);
});
test("reject unexpected callback, cancellation, wrong state and production before exchanging", async () => {
  for (const url of [
    "other://login?state=" + state + "&lovatCode=x",
    nativeLoginReturn + "?state=other&lovatCode=x",
    nativeLoginReturn + "?state=" + state + "&lovatError=denied",
  ]) {
    const { instance, requests } = client({ open: async () => new URL(url) });
    await assert.rejects(instance.login({ provider: "apple" }));
    assert.equal(requests.length, 0);
  }
  const { instance, requests } = client({ api: "https://api.lovat.app" });
  await assert.rejects(
    instance.login({ provider: "email", email: "a", password: "b" }),
  );
  assert.equal(requests.length, 0);
});
