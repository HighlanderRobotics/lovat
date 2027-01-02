import { Type, type Static } from "@sinclair/typebox";
import * as game from "@lovat/games/2026";

const options = <T extends readonly string[]>(values: T) =>
  Type.Union(values.map((value) => Type.Literal<T[number]>(value)));
const uuid = Type.String({
  pattern:
    "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$",
});
const integer = Type.Integer({
  minimum: Number.MIN_SAFE_INTEGER,
  maximum: Number.MAX_SAFE_INTEGER,
});
const count = Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER });
const time = Type.Number({ minimum: 0 });
const position = Type.Integer({
  minimum: 0,
  maximum: game.eventPositions.length - 1,
});
const optionalQuantity = game.eventActions.flatMap((action, index) =>
  game.quantityRequired.some((required) => required === action)
    ? []
    : [Type.Literal(index)],
);
export const EventTuple = Type.Union([
  Type.Tuple([time, Type.Union(optionalQuantity), position]),
  Type.Tuple([
    time,
    Type.Integer({ minimum: 0, maximum: game.eventActions.length - 1 }),
    position,
    count,
  ]),
]);
export type EventTuple = Static<typeof EventTuple>;

const fields = {
  noShow: Type.Optional(Type.Boolean()),
  robotRoles: Type.Array(options(game.robotRoles)),
  mobility: options(game.mobility),
  climbPosition: Type.Optional(options(game.climbPosition)),
  climbSide: Type.Optional(options(game.climbSide)),
  beached: options(game.beached),
  feederTypes: Type.Array(options(game.feederTypes)),
  intakeType: options(game.intakeType),
  driverAbility: integer,
  accuracy: Type.Optional(Type.Union([integer, Type.Null()])),
  disrupts: Type.Boolean(),
  defenseEffectiveness: integer,
  scoresWhileMoving: Type.Boolean(),
  autoClimb: options(game.autoClimb),
  endgameClimb: options(game.endgameClimb),
  appVersion: Type.Optional(Type.String()),
};
export const ReportSubmission = Type.Object({
  uuid: uuid,
  scouterUuid: uuid,
  tournamentKey: Type.String({ minLength: 1 }),
  matchType: options(game.matchType),
  matchNumber: Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
  teamNumber: Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
  startTime: Type.Integer({ minimum: 0, maximum: 8640000000000000 }),
  ...fields,
  notes: Type.String(),
  robotBrokeDescription: Type.Optional(
    Type.Union([Type.String(), Type.Null()]),
  ),
  events: Type.Array(EventTuple),
});
export type ReportSubmission = Static<typeof ReportSubmission>;
export const GameData = Type.Object(
  {
    ...fields,
    notes: Type.String({ maxLength: 50000 }),
    robotBrokeDescription: Type.Optional(
      Type.Union([Type.String({ maxLength: 50000 }), Type.Null()]),
    ),
    events: Type.Array(EventTuple, { maxItems: 10000 }),
  },
  { additionalProperties: false },
);
export type GameData = Static<typeof GameData>;
