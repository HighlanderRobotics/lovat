/** Rules consume elapsed seconds and comparable totals, never notes or identities. */
export interface ReportEvidence {
  earliest: number | null;
  latest: number | null;
  activity: number;
  points: number;
  scored: number;
}

export interface ScreeningPolicy {
  seconds?: number;
  pointLimit?: number;
  compareAlliance?: boolean;
}

// Only the 2026 report adapter knows about climb points.
export function reportBonus(
  event: string,
  auto: string,
  endgame: string,
): number {
  if (!event.startsWith("2026")) {
    return 0;
  }
  const levels: Record<string, number> = { L1: 10, L2: 20, L3: 30 };
  return (auto === "SUCCEEDED" ? 15 : 0) + (levels[endgame] ?? 0);
}

export function screeningPolicy(event: string): ScreeningPolicy {
  switch (event.slice(0, 4)) {
    case "2025":
      return { seconds: 153 };
    case "2026":
      return { seconds: 163, pointLimit: 800, compareAlliance: true };
    default:
      return {};
  }
}

export function reportEvidence(
  events: readonly {
    time: number;
    points: number;
    action: string;
    quantity?: number | null;
  }[],
  bonus = 0,
): ReportEvidence {
  let earliest: number | null = null;
  let latest: number | null = null;
  let activity = 0;
  let scored = 0;
  let points = bonus;
  for (const e of events) {
    earliest = Math.min(earliest ?? e.time, e.time);
    latest = Math.max(latest ?? e.time, e.time);
    if (e.time > 0) {
      activity++;
    }
    points += e.points;
    if (e.action === "STOP_SCORING") {
      scored += e.quantity ?? e.points;
    }
  }
  return { earliest, latest, activity, scored, points };
}

// The two score rules preserve the 2026 policy. Other games must opt in.
export function systemReasons(
  policy: ScreeningPolicy,
  report: ReportEvidence,
  completedAllianceScore?: number | null,
): string[] {
  const reasons: string[] = [];
  const { earliest, latest } = report;
  if (
    (earliest !== null && (!Number.isFinite(earliest) || earliest < 0)) ||
    (latest !== null && !Number.isFinite(latest))
  ) {
    reasons.push("INVALID_CLOCK");
  } else if (
    policy.seconds &&
    latest !== null &&
    latest > policy.seconds * 1.25
  ) {
    reasons.push("CLOCK_OVERRUN");
  }
  if (policy.pointLimit !== undefined && report.points > policy.pointLimit) {
    reasons.push("SEASON_POINT_LIMIT");
  }
  if (
    policy.compareAlliance &&
    completedAllianceScore != null &&
    completedAllianceScore >= 0 &&
    report.scored > completedAllianceScore
  ) {
    reasons.push("ABOVE_ALLIANCE_SCORE");
  }
  return reasons;
}

export interface ComparisonReport extends ReportEvidence {
  source: number;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Advisory only. Caller supplies eligible reports for this exact robot slot. */
export function reviewReasons(
  policy: ScreeningPolicy,
  report: ComparisonReport,
  slot: readonly ComparisonReport[],
): string[] {
  const reasons: string[] = [];
  if (
    policy.seconds &&
    (report.latest ?? 0) > policy.seconds * 1.1 &&
    (report.latest ?? 0) <= policy.seconds * 1.25
  ) {
    reasons.push("CHECK_CLOCK");
  }

  const sources = new Map<number, ComparisonReport[]>();
  for (const peer of slot) {
    if (peer.source === report.source) {
      continue;
    }
    const group = sources.get(peer.source) ?? [];
    group.push(peer);
    sources.set(peer.source, group);
  }

  if (sources.size < 2) {
    return reasons;
  }

  // Require independent, mutually consistent witnesses. A large disagreement
  // may reflect a breakdown or collection mode, so it never changes reliability.
  for (const key of ["activity", "points"] as const) {
    const peers = [...sources.values()].map((group) =>
      median(group.map((p) => p[key])),
    );
    const center = median(peers);
    if (
      center <= 0 ||
      !peers.every((v) => Math.abs(v - center) <= center * 0.25)
    ) {
      continue;
    }
    if (key === "activity" && report.activity === 0) {
      reasons.push("SILENT_WITH_ACTIVE_PEERS");
    } else if (report[key] > center * 3 || report[key] < center / 3) {
      reasons.push(
        key === "activity" ? "ACTIVITY_DISAGREEMENT" : "POINT_DISAGREEMENT",
      );
    }
  }
  return reasons;
}
