import { Id, Timestamp } from "./common.js";
import { type Static, Type } from "@sinclair/typebox";

export const SourceMode = Type.Union([
  Type.Literal("INCLUDE"),
  Type.Literal("EXCLUDE"),
]);

export const TeamSourceRule = Type.Object(
  {
    mode: SourceMode,
    items: Type.Array(
      Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
      { maxItems: 1000 },
    ),
  },
  { additionalProperties: false },
);

export const TournamentSourceRule = Type.Object(
  {
    mode: SourceMode,
    items: Type.Array(Type.String({ minLength: 1, maxLength: 128 }), {
      maxItems: 1000,
    }),
  },
  { additionalProperties: false },
);

export type TeamSourceRule = Static<typeof TeamSourceRule>;

export type TournamentSourceRule = Static<typeof TournamentSourceRule>;

export const Preferences = Type.Object(
  {
    season: Type.Integer({ minimum: 1992, maximum: 9999 }),
    currentEventId: Type.Union([Id, Type.Null()]),
    teamSourceRule: TeamSourceRule,
    tournamentSourceRule: TournamentSourceRule,
    revision: Id,
    updatedAt: Timestamp,
  },
  { additionalProperties: false },
);

export type Preferences = Static<typeof Preferences>;

export const PreferencePatch = Type.Partial(
  Type.Omit(Preferences, ["revision", "updatedAt"]),
  { minProperties: 1, additionalProperties: false },
);

export const optionFields = {
  label: Type.String(),
  secondaryLabel: Type.Optional(Type.String()),
  selected: Type.Boolean(),
  available: Type.Boolean(),
};

export const preferenceOptions = Type.Union([
  Type.Object(
    {
      kind: Type.Literal("current_events"),
      items: Type.Array(
        Type.Object(
          {
            ...optionFields,
            eventId: Id,
          },
          { additionalProperties: false },
        ),
        { maxItems: 50 },
      ),
      nextCursor: Type.Union([Type.String(), Type.Null()]),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      kind: Type.Literal("source_teams"),
      items: Type.Array(
        Type.Object(
          {
            ...optionFields,
            teamNumber: Type.Integer({ minimum: 1 }),
            sourceWorkspaceId: Id,
          },
          { additionalProperties: false },
        ),
        { maxItems: 50 },
      ),
      nextCursor: Type.Union([Type.String(), Type.Null()]),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      kind: Type.Literal("source_tournaments"),
      items: Type.Array(
        Type.Object(
          {
            ...optionFields,
            tournamentKey: Id,
            eventId: Id,
          },
          { additionalProperties: false },
        ),
        { maxItems: 50 },
      ),
      nextCursor: Type.Union([Type.String(), Type.Null()]),
    },
    { additionalProperties: false },
  ),
]);
