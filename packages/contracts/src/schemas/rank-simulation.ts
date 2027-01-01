import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";

const team = Type.Integer({ minimum: 1, maximum: 2147483647 });
const outcome = Type.Union([
  Type.Literal("red"),
  Type.Literal("blue"),
  Type.Literal("tie"),
]);
/** A single qualification match in the season-specific Lovat ranking model. */
const side = Type.Object(
  {
    teams: Type.Array(team, { minItems: 3, maxItems: 3 }),
    score: Type.Union([Type.Number({ minimum: 0 }), Type.Null()]),
    /** For played matches, total official RP; otherwise modeled bonus RP only. */
    rankingPoints: Type.Union([Type.Integer({ minimum: 0 }), Type.Null()]),
  },
  { additionalProperties: false },
);
const match = Type.Object(
  {
    key: Type.String({ minLength: 1 }),
    number: Type.Integer({ minimum: 1 }),
    completed: Type.Boolean(),
    surrogateTeams: Type.Optional(Type.Array(team, { maxItems: 6 })),
    disqualifiedTeams: Type.Optional(Type.Array(team, { maxItems: 6 })),
    outcome: Type.Union([outcome, Type.Null()]),
    red: side,
    blue: side,
  },
  { additionalProperties: false },
);
export const RankSimulationData = Type.Object(
  {
    season: Type.Literal(2026),
    eventId: Type.String({ minLength: 1 }),
    matches: Type.Array(match, { maxItems: 1000 }),
  },
  { additionalProperties: false },
);
export type RankSimulationData = Static<typeof RankSimulationData>;
export type RankSimulationMatch = Static<typeof match>;
export type RankSimulationOutcome = Static<typeof outcome>;

export function parseRankSimulationData(
  value: unknown,
): RankSimulationData | null {
  return Value.Check(RankSimulationData, value) ? value : null;
}
