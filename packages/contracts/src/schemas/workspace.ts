import { Id, Timestamp } from "./common.js";
import { Type } from "@sinclair/typebox";

export const positiveCount = Type.Integer({ minimum: 0 });

export const Workspace = Type.Object(
  {
    workspaceId: Id,
    teamId: Id,
    teamNumber: Type.Integer({ minimum: 1 }),
    verifiedContactEmail: Type.Union([Type.String(), Type.Null()]),
    season: Type.Integer(),
    stats: Type.Object(
      {
        reportsSubmitted: positiveCount,
        matchesScouted: positiveCount,
        eventsScouted: positiveCount,
        asOf: Timestamp,
      },
      { additionalProperties: false },
    ),
    memberCount: positiveCount,
    capabilities: Type.Array(Type.String()),
    revision: Id,
  },
  { additionalProperties: false },
);
