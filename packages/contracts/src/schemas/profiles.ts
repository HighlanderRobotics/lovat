import { Id, Role, Timestamp } from "./common.js";
import { Type } from "@sinclair/typebox";

export const Profile = Type.Object(
  {
    userId: Id,
    displayName: Type.Union([Type.String(), Type.Null()]),
    displayNameConfirmed: Type.Boolean(),
    email: Type.Union([Type.String(), Type.Null()]),
    avatarMediaId: Type.Union([Id, Type.Null()]),
    membershipSummary: Type.Union([
      Type.Object(
        {
          workspaceId: Id,
          name: Type.String(),
          teamNumber: Type.Integer(),
          role: Role,
        },
        { additionalProperties: false },
      ),
      Type.Null(),
    ]),
    capabilities: Type.Array(Type.String()),
    revision: Id,
    updatedAt: Timestamp,
  },
  { additionalProperties: false },
);
