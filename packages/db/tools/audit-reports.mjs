// Read only the de-identified snapshot. Keep any optional case file private.
import {
  createReadStream,
  createWriteStream,
  existsSync,
  readFileSync,
} from "node:fs";
import { createInterface } from "node:readline";
import { join } from "node:path";
import {
  screeningPolicy,
  reviewReasons,
  systemReasons,
} from "../dist/report-screening.js";

const [folder, ...files] = process.argv.slice(2);
if (!files.length)
  throw Error("Usage: node audit-reports.mjs TBA_FOLDER SNAPSHOT.jsonl [...]");
const result = {};
const cases = process.env.SCREENING_CASES
  ? createWriteStream(process.env.SCREENING_CASES, { flags: "wx", mode: 0o600 })
  : undefined;
function scores(event) {
  const map = new Map();
  if (!/^[a-z0-9_-]+$/i.test(event)) return map;
  const path = join(folder, event + ".json");
  if (!existsSync(path)) return map;
  for (const m of JSON.parse(readFileSync(path, "utf8"))) {
    if (m.event_key !== event || m.comp_level !== "qm" || !m.actual_time)
      continue;
    for (const a of Object.values(m.alliances)) {
      if (!Number.isFinite(a.score) || a.score < 0) continue;
      for (const t of a.team_keys) map.set(m.match_number + "/" + t, a.score);
    }
  }
  return map;
}
function inspect(group, score) {
  if (!group.length) return;
  const { event, kind } = group[0],
    year = event.slice(0, 4);
  const policy = screeningPolicy(event);
  const key = year + " " + kind;
  const summary = (result[key] ??= {
    reports: 0,
    empty: 0,
    silent: 0,
    covered: 0,
    legacy: 0,
    system: 0,
    review: 0,
    clear: 0,
    eligiblePeers: 0,
    withinTenOfAlliance: 0,
    reasons: {},
  });
  const rows = group.map((r) => ({ ...r, points: r.points + r.bonus }));
  const reasons = rows.map((r) => systemReasons(policy, r, score));
  const eligible = rows.filter((r, i) => !reasons[i].length);
  rows.forEach((r, i) => {
    summary.reports++;
    if (r.taps === 0) summary.empty++;
    if (r.activity === 0) summary.silent++;
    if (score !== undefined && policy.compareAlliance) summary.covered++;
    const system = reasons[i];
    if (
      system.some(
        (s) => s === "SEASON_POINT_LIMIT" || s === "ABOVE_ALLIANCE_SCORE",
      )
    )
      summary.legacy++;
    if (
      !system.length &&
      new Set(
        eligible.filter((e) => e.source !== r.source).map((e) => e.source),
      ).size >= 2
    )
      summary.eligiblePeers++;
    const flags = system.length ? system : reviewReasons(policy, r, eligible);
    if (system.includes("ABOVE_ALLIANCE_SCORE") && r.scored - score <= 10) {
      summary.withinTenOfAlliance++;
    }
    if (flags.length && cases) {
      cases.write(
        JSON.stringify({
          event,
          kind,
          match: r.qm,
          team: r.team,
          slot: r.slot,
          index: i + 1,
          recommendation: system.length ? "SYSTEM" : "REVIEW",
          reasons: flags,
          latest: r.latest,
          activity: r.activity,
          points: r.points,
          scored: r.scored,
          allianceScore: score,
        }) + "\n",
      );
    }
    summary[system.length ? "system" : flags.length ? "review" : "clear"]++;
    for (const reason of flags)
      summary.reasons[reason] = (summary.reasons[reason] ?? 0) + 1;
  });
}
for (const filename of files) {
  let current,
    slot,
    group = [],
    board = new Map();
  for await (const line of createInterface({
    input: createReadStream(filename),
    crlfDelay: Infinity,
  })) {
    const r = JSON.parse(line);
    const key = [r.event, r.kind, r.qm, r.team, r.slot].join("/");
    if (current !== key) {
      inspect(group, slot);
      if (group[0]?.event !== r.event) board = scores(r.event);
      current = key;
      group = [];
      slot =
        r.kind === "QUALIFICATION"
          ? board.get(r.qm + "/frc" + r.team)
          : undefined;
    }
    group.push(r);
  }
  inspect(group, slot);
}
cases?.end();
console.log(JSON.stringify(result, null, 2));
