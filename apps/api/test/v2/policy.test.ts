import { describe, test, expect } from "bun:test";
import {
  normalizeRules,
  selectSources,
  legacyRole,
  capabilities,
  requireAdmin,
} from "../../src/v2/platform/policy.ts";
import {
  matches,
  entityTags,
  cursorCodec,
  readJson,
} from "../../src/v2/platform/http.ts";

describe("source policy", () => {
  test("empty include stays empty; exclusion admits newly authorized sources", () => {
    expect(selectSources([8033, 254], { mode: "INCLUDE", items: [] })).toEqual(
      [],
    );
    expect(selectSources([8033, 254], { mode: "EXCLUDE", items: [] })).toEqual([
      8033, 254,
    ]);
    expect(
      selectSources([8033, 254, 1678], { mode: "EXCLUDE", items: [254] }),
    ).toEqual([8033, 1678]);
    expect(selectSources([8033], { mode: "INCLUDE", items: [254] })).toEqual(
      [],
    );
  });
  test("canonical rules preserve type, mode, ordinal case and stale selectors", () => {
    expect(
      normalizeRules(
        { mode: "INCLUDE", items: [8033, 254, 8033] },
        { mode: "EXCLUDE", items: ["z", "Z", "z", " old "] },
      ),
    ).toEqual({
      teamSourceRule: { mode: "INCLUDE", items: [254, 8033] },
      tournamentSourceRule: { mode: "EXCLUDE", items: [" old ", "Z", "z"] },
    });
    expect(() => normalizeRules(null, { mode: "EXCLUDE", items: [] })).toThrow(
      "source_preferences_unavailable",
    );
  });
  test("legacy roles map once and members never receive shared write capabilities", () => {
    expect(legacyRole("SCOUTING_LEAD")).toBe("admin");
    expect(legacyRole("ANALYST")).toBe("member");
    expect(() => legacyRole("superadmin")).toThrow();
    expect(
      capabilities("member").some((item) =>
        /manage|write|create|share/.test(item),
      ),
    ).toBe(false);
    expect(() => requireAdmin("member")).toThrow("permission_denied");
    expect(() => requireAdmin("admin")).not.toThrow();
  });
});

describe("HTTP boundaries", () => {
  test("entity-tag parsing handles weak tags, lists and embedded commas", () => {
    expect(entityTags('W/"a,b", "other"')).toEqual([
      { weak: true, value: "a,b" },
      { weak: false, value: "other" },
    ]);
    expect(matches('W/"a,b", "other"', '"a,b"')).toBe(true);
    expect(matches('W/"a,b"', '"a,b"', true)).toBe(false);
    expect(matches("*", '"anything"')).toBe(true);
    expect(() => entityTags('"x",')).toThrow("invalid_validator");
    expect(() => entityTags('junk "x"')).toThrow("invalid_validator");
  });
  test("signed cursors reject tampering", () => {
    const codec = cursorCodec("test-key");
    const token = codec.encode({ user: "one", snapshot: 1 });
    expect(codec.decode(token)).toEqual({ user: "one", snapshot: 1 });
    expect(() => codec.decode(token + "x")).toThrow("invalid_cursor");
  });
  test("streamed body limits and depth are enforced without trusting content length", async () => {
    const make = (body: string) =>
      new Request("http://localhost/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      });
    await expect(readJson(make('{"x":"large"}'), 5)).rejects.toThrow(
      "request_too_large",
    );
    await expect(
      readJson(make("[".repeat(33) + "0" + "]".repeat(33)), 1000),
    ).rejects.toThrow("invalid_request");
    expect(await readJson(make('{"x":"[{}]"}'), 100)).toEqual({ x: "[{}]" });
  });
});
