import { Id, Role, Timestamp } from "./common.js";
import { Type } from "@sinclair/typebox";

export const Member = Type.Object(
  {
    membershipId: Id,
    userId: Id,
    displayName: Type.String(),
    workspaceDisplayNameOverride: Type.Union([Type.String(), Type.Null()]),
    role: Role,
    joinedAt: Timestamp,
    capabilities: Type.Array(Type.String()),
    revision: Id,
    updatedAt: Timestamp,
  },
  { additionalProperties: false },
);
