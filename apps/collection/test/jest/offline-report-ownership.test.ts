import { beforeEach, expect, jest, test } from "@jest/globals";
import {
  reportPost,
  queueReportRequest,
} from "../../lib/lovatAPI/reportLifecycle";
import { useUrlPrefix } from "../../lib/lovatAPI/lovatAPI";
import { useTeamStore } from "../../lib/storage/userStores";
import { sendReport } from "../../lib/lovatAPI/collectionRequests";
import { makeReport, meta } from "./fixtures";

const origin = "https://alpha.example.invalid";
const tracked = {
  ...meta,
  collection: {
    sourceTeamNumber: 8033,
    endTime: 2000,
    postMatch: {
      revision: "12345678-1234-4234-8234-123456789abc",
      answers: { rating: 4 },
    },
  },
};

beforeEach(() => {
  useTeamStore.setState({ code: "synthetic-original-code", number: 8033 });
  useUrlPrefix.setState({ urlPrefix: origin });
  jest.mocked(fetch).mockResolvedValue(new Response("{}"));
});

test("an offline report cannot be uploaded while signed into another team", () => {
  useTeamStore.setState({ code: "synthetic-other", number: 254 });
  expect(() => reportPost(tracked)).toThrow("original team");
  expect(fetch).not.toHaveBeenCalled();
});

test("a queued upload retains its original team, scout and API origin after settings change", async () => {
  const report = makeReport();
  const post = reportPost(tracked);
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const earlier = queueReportRequest(report.uuid, () => wait);
  const upload = queueReportRequest(report.uuid, () =>
    sendReport(post, report, tracked),
  );
  useTeamStore.setState({ code: "synthetic-other", number: 254 });
  useUrlPrefix.setState({ urlPrefix: "https://other.example.invalid" });
  release();
  await Promise.all([earlier, upload]);
  const calls = jest.mocked(fetch).mock.calls;
  expect(calls.map(([url]) => url)).toEqual([
    origin + "/collection/load",
    origin + "/collection/start",
    origin + "/collection/end",
    origin + "/collection/submit",
  ]);
  for (const [, options] of calls) {
    expect(options?.headers).toMatchObject({
      "X-Team-Code": "synthetic-original-code",
      "X-Scouter-UUID": meta.scouterUUID,
    });
  }
  expect(JSON.parse(String(calls.at(-1)?.[1]?.body)).postMatch).toEqual(
    tracked.collection.postMatch,
  );
});
