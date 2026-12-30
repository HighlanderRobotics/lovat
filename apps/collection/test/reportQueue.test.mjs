import { test } from "node:test";
import assert from "node:assert/strict";
import { queueReportRequest } from "../lib/lovatAPI/reportQueue.ts";
import { sendReport } from "../lib/lovatAPI/collectionRequests.ts";

test("same report retries wait for the current lifecycle request to finish", async () => {
  const release = Promise.withResolvers();
  const entered = Promise.withResolvers();
  const order = [];
  const first = queueReportRequest("serial", async () => {
    order.push("first");
    entered.resolve();
    await release.promise;
    order.push("first finished");
  });
  await entered.promise;
  const retry = queueReportRequest("serial", async () => {
    order.push("retry");
  });
  await Promise.resolve();
  assert.deepEqual(order, ["first"]);
  release.resolve();
  await Promise.all([first, retry]);
  assert.deepEqual(order, ["first", "first finished", "retry"]);
});

test("a failed live sync does not poison the queued final upload", async () => {
  const calls = [];
  const report = { uuid: "offline-queue", startTime: 1000 };
  const meta = {
    scouterUUID: "synthetic-scout",
    teamNumber: 254,
    matchIdentity: {
      tournamentKey: "2026test",
      matchType: "QUALIFIER",
      matchNumber: 1,
    },
    collection: {
      sourceTeamNumber: 8033,
      endTime: 2000,
      postMatch: {
        revision: "cached",
        answers: { rating: 3 },
      },
    },
  };
  const failure = queueReportRequest(report.uuid, async () => {
    throw new Error("Offline");
  });
  const submitted = queueReportRequest(report.uuid, () =>
    sendReport(
      async (path, body) => {
        calls.push({ path, body });
        return { ok: true, json: async () => ({}) };
      },
      report,
      meta,
    ),
  );
  await assert.rejects(failure, /Offline/);
  await submitted;
  assert.deepEqual(
    calls.map(({ path }) => path),
    [
      "/collection/load",
      "/collection/start",
      "/collection/end",
      "/collection/submit",
    ],
  );
  assert.deepEqual(calls.at(-1).body.postMatch, meta.collection.postMatch);
});

test("an offline request for one report does not block uploading a different report", async () => {
  const release = Promise.withResolvers();
  const entered = Promise.withResolvers();
  const first = queueReportRequest("blocked", async () => {
    entered.resolve();
    await release.promise;
  });
  await entered.promise;
  let otherUploaded = false;
  await queueReportRequest("independent", async () => {
    otherUploaded = true;
  });
  assert.equal(otherUploaded, true);
  release.resolve();
  await first;
});
