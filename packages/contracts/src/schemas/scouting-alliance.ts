import { Type } from "@sinclair/typebox";
import { Id } from "./common.js";

const strict = { additionalProperties: false };
const TeamNumber = Type.Integer({ minimum: 1, maximum: 2147483647 });
const Ordinal = Type.Integer({ minimum: 1 });
const Note = Type.Union([Type.String({ maxLength: 240 }), Type.Null()]);
const Contact = Type.Union([Type.String({ maxLength: 240 }), Type.Null()]);
const Availability = {
  looking: Type.Boolean(),
  note: Note,
  contact: Contact,
};
const MemberName = Type.String({ maxLength: 120 });
const names = Type.Array(MemberName, { maxItems: 100 });
const contributors = Type.Array(TeamNumber, { maxItems: 1000 });
const sixStations = <T extends typeof names | typeof contributors>(value: T) =>
  Type.Object(
    { R1: value, R2: value, R3: value, B1: value, B2: value, B3: value },
    strict,
  );

export const ScoutingAllianceState = Type.Object(
  {
    ownTeamNumber: TeamNumber,
    availability: Type.Object(Availability, strict),
    alliance: Type.Union([
      Type.Object(
        {
          id: Id,
          members: Type.Array(TeamNumber, { maxItems: 1000 }),
        },
        strict,
      ),
      Type.Null(),
    ]),
    teams: Type.Array(
      Type.Object(
        {
          teamNumber: TeamNumber,
          name: Type.String(),
          ...Availability,
          allianceId: Type.Union([Id, Type.Null()]),
        },
        strict,
      ),
      { maxItems: 1000 },
    ),
    pending: Type.Array(
      Type.Object(
        {
          id: Id,
          allianceId: Id,
          teamNumber: TeamNumber,
          kind: Type.Union([Type.Literal("invite"), Type.Literal("request")]),
          direction: Type.Union([
            Type.Literal("incoming"),
            Type.Literal("outgoing"),
          ]),
        },
        strict,
      ),
      { maxItems: 2000 },
    ),
    partnerShifts: Type.Array(
      Type.Object(
        {
          teamNumber: TeamNumber,
          startOrdinal: Ordinal,
          endOrdinal: Ordinal,
          slots: sixStations(names),
        },
        strict,
      ),
      { maxItems: 1000 },
    ),
    coverage: Type.Array(
      Type.Object(
        {
          ordinal: Ordinal,
          stations: sixStations(contributors),
        },
        strict,
      ),
      { maxItems: 1000 },
    ),
  },
  strict,
);

export const ScoutingAllianceAction = Type.Union([
  Type.Object({ action: Type.Literal("create") }, strict),
  Type.Object({ action: Type.Literal("leave") }, strict),
  Type.Object(
    {
      action: Type.Literal("availability"),
      looking: Type.Boolean(),
      note: Type.Optional(Note),
      contact: Type.Optional(Contact),
    },
    strict,
  ),
  Type.Object(
    { action: Type.Literal("invite"), teamNumber: TeamNumber },
    strict,
  ),
  Type.Object({ action: Type.Literal("request"), allianceId: Id }, strict),
  Type.Object({ action: Type.Literal("accept"), pendingId: Id }, strict),
  Type.Object({ action: Type.Literal("decline"), pendingId: Id }, strict),
]);
