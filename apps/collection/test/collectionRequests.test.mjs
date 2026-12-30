import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sendReport,
  sendReportLifecycle,
} from "../lib/lovatAPI/collectionRequests.ts";

const meta = {
  scouterUUID: "scout",
  teamNumber: 254,
  matchIdentity: {
    tournamentKey: "2026test",
    matchType: "PLAYOFF",
    matchNumber: 7,
  },
  collection: { sourceTeamNumber: 8033, endTime: 2000 },
};
const report = { uuid: "client-uuid", startTime: 1000 };
const recorder = (failAt) => {
  const calls = [];
  return {
    calls,
    post: async (path, body) => {
      calls.push({ path, body });
      return {
        ok: path !== failAt,
        json: async () => ({ displayError: "Offline retry needed" }),
      };
    },
  };
};

test("loads manual playoffs without guessing the canonical match key", async () => {
  const { post, calls } = recorder();
  await sendReportLifecycle(post, report.uuid, {
    ...meta,
    collection: { sourceTeamNumber: 8033 },
  });
  assert.deepEqual(calls, [
    {
      path: "/collection/load",
      body: {
        uuid: "client-uuid",
        teamNumber: 254,
        matchIdentity: {
          tournamentKey: "2026test",
          matchType: "ELIMINATION",
          matchNumber: 7,
        },
        trainingAttemptUuid: undefined,
      },
    },
  ]);
});

test("replays offline lifecycle in order with original UUID and timestamps", async () => {
  const { post, calls } = recorder();
  await sendReport(post, report, meta);
  assert.deepEqual(
    calls.map(({ path }) => path),
    [
      "/collection/load",
      "/collection/start",
      "/collection/end",
      "/collection/submit",
    ],
  );
  assert.deepEqual(calls[1].body, { uuid: "client-uuid", startTime: 1000 });
  assert.deepEqual(calls[2].body, { uuid: "client-uuid", endTime: 2000 });
  assert.equal(calls[3].body, report);
  await sendReport(post, report, meta);
  assert.deepEqual(calls.slice(0, 4), calls.slice(4));
});

for (const stage of ["load", "start", "end"]) {
  test(`stops on a failed ${stage} without submitting a partial report`, async () => {
    const { post, calls } = recorder(`/collection/${stage}`);
    await assert.rejects(
      () => sendReport(post, report, meta),
      /Offline retry needed/,
    );
    assert.equal(calls.at(-1).path, `/collection/${stage}`);
    assert.ok(!calls.some(({ path }) => path === "/collection/submit"));
  });
}

test("keeps legacy offline reports on the original upload contract", async () => {
  const { post, calls } = recorder();
  await sendReport(post, report, { ...meta, collection: undefined });
  assert.deepEqual(calls, [{ path: "/collection/scoutreports", body: report }]);
});

test("requires a recorded end time before uploading a new report", async () => {
  const { post, calls } = recorder();
  await assert.rejects(
    () =>
      sendReport(post, report, {
        ...meta,
        collection: { sourceTeamNumber: 8033 },
      }),
    /End the match/,
  );
  assert.deepEqual(calls, []);
});

test("keeps training attempts bound to load requests", async () => {
  const { post, calls } = recorder();
  await sendReport(post, report, {
    ...meta,
    collection: {
      ...meta.collection,
      trainingAttemptUuid: "attempt",
    },
  });
  assert.equal(calls[0].body.trainingAttemptUuid, "attempt");
});

test("paired training uploads use their session endpoint", async () => {
  const { post, calls } = recorder();
  await sendReport(post, report, {
    ...meta,
    collection: {
      ...meta.collection,
      trainingAttemptUuid: "attempt",
      trainingSessionUuid: "session",
    },
  });
  assert.equal(calls.at(-1).path, "/collection/training/session/submit");
  assert.ok(!calls.some(({ path }) => path === "/collection/scoutreports"));
});

test("keeps private answers out of lifecycle and shareable report objects", async () => {
  const { post, calls } = recorder();
  const postMatch = { revision: "revision", answers: { rating: 3 } };
  await sendReport(post, report, {
    ...meta,
    collection: { ...meta.collection, postMatch },
  });
  assert.deepEqual(calls.at(-1).body, { ...report, postMatch });
  assert.ok(calls.slice(0, -1).every(({ body }) => !("postMatch" in body)));
  assert.ok(!("postMatch" in report));
});

test("network loss after submit acknowledgement retries identical private answers from saved history", async () => {
  const postMatch = {
    revision: "11111111-1111-4111-8111-111111111111",
    answers: { rating: 3, choices: ["a", "b"], notes: "Synthetic" },
  };
  const tracked = { ...meta, collection: { ...meta.collection, postMatch } };
  const stored = JSON.stringify({
    scoutReport: report,
    meta: tracked,
    uploaded: false,
  });
  const calls = [];
  const received = new Map();
  let dropAck = true;
  const post = async (path, body) => {
    calls.push({ path, body: structuredClone(body) });
    if (path === "/collection/submit") {
      const existing = received.get(body.uuid);
      if (existing) assert.deepEqual(existing, body);
      else received.set(body.uuid, structuredClone(body));
      if (dropAck) {
        dropAck = false;
        throw new Error("Connection lost after server write");
      }
    }
    return { ok: true, json: async () => ({}) };
  };
  await assert.rejects(sendReport(post, report, tracked), /Connection lost/);
  const rehydrated = JSON.parse(stored);
  assert.equal(rehydrated.uploaded, false);
  await sendReport(post, rehydrated.scoutReport, rehydrated.meta);
  assert.deepEqual(calls.slice(4), calls.slice(0, 4));
  assert.equal(received.size, 1);
  assert.deepEqual(received.get(report.uuid).postMatch, postMatch);
});

for (const stage of ["load", "start", "end", "submit"]) {
  test(`offline interruption at ${stage} preserves private answers for a full retry`, async () => {
    const tracked = {
      ...meta,
      collection: {
        ...meta.collection,
        postMatch: {
          revision: "revision",
          answers: { rating: 0, choices: ["none"] },
        },
      },
    };
    const { post, calls } = recorder("/collection/" + stage);
    await assert.rejects(
      sendReport(post, report, tracked),
      /Offline retry needed/,
    );
    assert.equal(calls.at(-1).path, "/collection/" + stage);
    assert.equal(
      calls.filter(({ body }) => "postMatch" in body).length,
      stage === "submit" ? 1 : 0,
    );
    const retry = recorder();
    await sendReport(retry.post, report, tracked);
    assert.deepEqual(
      retry.calls.at(-1).body.postMatch,
      tracked.collection.postMatch,
    );
    assert.equal(retry.calls.at(-1).body.uuid, report.uuid);
  });
}

test("old definition revision is preserved instead of substituting the current definition", async () => {
  const old = { revision: "cached-revision", answers: { rating: 1 } };
  const { post, calls } = recorder();
  await sendReport(post, report, {
    ...meta,
    collection: { ...meta.collection, postMatch: old },
  });
  assert.equal(calls.at(-1).body.postMatch.revision, "cached-revision");
});

test("training submissions never attach private competition questions, even with stale metadata", async () => {
  const { post, calls } = recorder();
  await sendReport(post, report, {
    ...meta,
    collection: {
      ...meta.collection,
      trainingAttemptUuid: "attempt",
      trainingSessionUuid: "session",
      postMatch: {
        revision: "revision",
        answers: { sensitive: "Synthetic answer" },
      },
    },
  });
  assert.equal(calls.at(-1).path, "/collection/training/session/submit");
  assert.ok(calls.every(({ body }) => !("postMatch" in body)));
});
