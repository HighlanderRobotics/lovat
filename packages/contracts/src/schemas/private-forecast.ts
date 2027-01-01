import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
const text = Type.String({ minLength: 1, maxLength: 150 });
const positive = Type.Integer({ minimum: 1, maximum: 2147483647 });
const time = Type.String({ minLength: 20, maxLength: 40 });
const score = Type.Number({ minimum: 0 });
export const PrivateForecastSnapshot = Type.Object({
  event: text,
  matchKey: text,
  label: Type.String({ minLength: 1, maxLength: 40 }),
  method: Type.Literal("lovat-own-team-match-average-v1"),
  capturedAt: time,
  lineup: Type.Array(
    Type.Object({
      teamNumber: positive,
      robotBuildId: Type.Union([
        Type.String({ minLength: 1, maxLength: 256 }),
        Type.Null(),
      ]),
      matches: Type.Integer({ minimum: 2, maximum: 16 }),
    }),
    { minItems: 6, maxItems: 6 },
  ),
  redEstimate: score,
  blueEstimate: score,
});
const Status = Type.Union(
  [
    "pending",
    "scored",
    "lineup_changed",
    "capture_not_before_start",
    "official_timing_missing",
    "not_available",
  ].map((v) =>
    Type.Literal(
      v as
        | "pending"
        | "scored"
        | "lineup_changed"
        | "capture_not_before_start"
        | "official_timing_missing"
        | "not_available",
    ),
  ),
);
export const PrivateForecastHistory = Type.Object({
  event: text,
  teamNumber: positive,
  season: Type.Integer(),
  candidates: Type.Array(
    Type.Object({ matchKey: text, label: text, scheduledAt: time }),
    { maxItems: 1000 },
  ),
  rows: Type.Array(
    Type.Object({
      snapshot: PrivateForecastSnapshot,
      status: Status,
      actualRed: Type.Union([score, Type.Null()]),
      actualBlue: Type.Union([score, Type.Null()]),
    }),
    { maxItems: 1000 },
  ),
});
export type PrivateForecastHistory = Static<typeof PrivateForecastHistory>;
export function parsePrivateForecastHistory(
  value: unknown,
): PrivateForecastHistory {
  if (
    !Value.Check(PrivateForecastHistory, value) ||
    value.candidates.some((c) => !Number.isFinite(Date.parse(c.scheduledAt))) ||
    value.rows.some(
      (r) =>
        r.snapshot.event !== value.event ||
        !Number.isFinite(Date.parse(r.snapshot.capturedAt)) ||
        new Set(r.snapshot.lineup.map((t) => t.teamNumber)).size !== 6 ||
        (r.status === "scored" &&
          (r.actualRed === null || r.actualBlue === null)),
    )
  )
    throw new Error("Invalid forecast history response");
  return value;
}
