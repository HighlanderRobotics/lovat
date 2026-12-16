import { Id } from "./common.js";
import { Type } from "@sinclair/typebox";

export const OnboardingTeam = Type.Object(
  {
    teamId: Id,
    teamNumber: Type.Integer({ minimum: 1 }),
    name: Type.String(),
    registrationState: Type.Union([
      Type.Literal("unregistered"),
      Type.Literal("registered"),
      Type.Literal("pendingOwn"),
      Type.Literal("pendingOther"),
    ]),
  },
  { additionalProperties: false },
);
